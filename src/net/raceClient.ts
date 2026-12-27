import { LiveSource } from './liveSource';
import { pack, PROTOCOL_VERSION, unpack, type ClientMessage, type ErrorCode, type RoomState, type ServerMessage } from '../../shared/protocol';
import type { Snapshot } from '../../shared/snapshot';
import { ServerClock } from './serverClock';

/** Why we're not in a room: something the server said, no server at all, or gone for too long. */
export type Problem = ErrorCode | 'offline' | 'lost-place';

/**
 * A free server sleeps when nobody is racing and needs about a minute to wake up. Meanwhile
 * a connection may hang or be refused, so keep trying for this long before giving up.
 */
const WAKE_UP_MS = 150_000;
/** After this long with no answer, tell the player that the server is probably asleep. */
const ASLEEP_AFTER_MS = 3_000;
/** Give up on one attempt to connect after this long, and wait a little before the next. */
const FIRST_CONNECT = { timeout: 20_000, retry: 3_000 };
const RECONNECT = { timeout: 3_000, retry: 1_000 };
/**
 * Stop trying to come back after this long. The server keeps the seat for 15 seconds, but
 * it can take up to 10 to notice we've gone, so trying a bit longer is worth it.
 */
const GIVE_UP_MS = 30_000;
/** A ping unanswered for this long means the connection is dead, even if nobody said so. */
const SILENCE_MS = 3_500;
const MAX_UNSENT_BYTES = 2_000;

/**
 * One player's connection to a race room. It knows nothing about Phaser: scenes read its
 * fields and get told when something changed. If the connection drops, it keeps trying to
 * get the same seat back.
 */
export class RaceClient {
  room: RoomState | undefined;
  problem: Problem | undefined;
  /** True while the connection is gone and we're trying to get it back. */
  reconnecting = false;
  /** True while we wait for a server that is probably asleep. */
  waking = false;
  readonly clock = new ServerClock();
  /** The other player's movement in this race. */
  rival = new LiveSource();

  private socket: WebSocket | undefined;
  private token: string | undefined;
  private listeners = new Set<() => void>();
  private done = false; // left, or failed for good
  private droppedAt: number | undefined;
  private unansweredSince: number | undefined;
  private pinger: ReturnType<typeof setTimeout> | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private asleep: ReturnType<typeof setTimeout>;
  private readonly giveUpAt = performance.now() + WAKE_UP_MS; // only until we first get in

  /** @param code room to join; leave it out to make a new one */
  constructor(
    private url: string,
    private code?: string,
  ) {
    this.token = code && loadSeat(code); // set if this page was refreshed during a race
    this.asleep = setTimeout(() => {
      this.waking = true;
      this.changed();
    }, ASLEEP_AFTER_MS);
    this.connect();
  }

  /** Be told about any change. Returns a function that stops it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Milliseconds since "go": negative during the countdown, undefined with no race. */
  raceTime(): number | undefined {
    const startAt = this.room?.startAt;
    return startAt == null ? undefined : this.clock.since(startAt);
  }

  sendPosition(s: Snapshot): void {
    // If messages are piling up unsent, skip some: a late position is worthless.
    if ((this.socket?.bufferedAmount ?? 0) < MAX_UNSENT_BYTES) this.send({ type: 'pos', s: pack(s) });
  }

  sendFinish(s: Snapshot): void {
    this.send({ type: 'finish', s: pack(s) });
  }

  ready(): void {
    this.send({ type: 'ready' });
  }

  leave(): void {
    if (this.done) return;
    this.send({ type: 'leave' });
    this.stop();
    this.listeners.clear();
  }

  private connect(): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    const wait = this.reconnecting ? RECONNECT.timeout : Math.min(FIRST_CONNECT.timeout, this.giveUpAt - performance.now());
    const timeout = setTimeout(() => this.dropped(socket), wait);
    socket.onopen = () => {
      clearTimeout(timeout);
      const v = PROTOCOL_VERSION;
      if (this.code && this.token) this.send({ type: 'resume', v, room: this.code, token: this.token });
      else this.send(this.code ? { type: 'join', v, room: this.code } : { type: 'create', v });
      this.unansweredSince = undefined;
      this.ping(5);
    };
    socket.onmessage = (e) => {
      if (this.socket === socket) this.receive(JSON.parse(String(e.data)) as ServerMessage);
    };
    socket.onclose = () => {
      clearTimeout(timeout);
      this.dropped(socket);
    };
  }

  private receive(m: ServerMessage): void {
    switch (m.type) {
      case 'pos':
        return this.rival.add(unpack(m.s), this.raceTime() ?? 0);
      case 'pong': {
        const first = !this.clock.matched;
        this.unansweredSince = undefined;
        this.clock.learn(m.t, m.now, performance.now());
        if (first) this.changed();
        return;
      }
      case 'welcome':
        this.code = m.room;
        this.token = m.token;
        saveSeat(m.room, m.token);
        this.reconnecting = false;
        this.droppedAt = undefined;
        this.awake();
        return;
      case 'room':
        if (m.startAt !== this.room?.startAt) this.rival = new LiveSource(); // a new race
        this.room = m;
        return this.changed();
      case 'error':
        if (m.code !== 'not-found' || !this.token) return this.fail(m.code);
        if (this.room) return this.fail('lost-place');
        // The page was refreshed too late to get the old seat back, so join like anyone else.
        this.token = undefined;
        this.disconnect();
        return this.connect();
    }
  }

  private send(m: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  /** A few quick pings to match clocks early, then one a second. */
  private ping(quick: number): void {
    const now = performance.now();
    if (this.unansweredSince !== undefined && now - this.unansweredSince > SILENCE_MS) return this.dropped(this.socket!);
    this.unansweredSince ??= now;
    this.send({ type: 'ping', t: now });
    this.pinger = setTimeout(() => this.ping(quick - 1), quick > 0 ? 200 : 1000);
  }

  private dropped(socket: WebSocket): void {
    if (this.socket !== socket) return; // an old one we've already given up on
    this.disconnect();
    const now = performance.now();
    if (!this.room) {
      // Never got in. Maybe the server is still waking up.
      if (now + FIRST_CONNECT.retry >= this.giveUpAt) return this.fail('offline');
      this.retry = setTimeout(() => this.connect(), FIRST_CONNECT.retry);
      return;
    }
    this.droppedAt ??= now;
    if (now - this.droppedAt > GIVE_UP_MS) return this.fail('offline');
    this.reconnecting = true;
    this.retry = setTimeout(() => this.connect(), RECONNECT.retry);
    this.changed();
  }

  private disconnect(): void {
    clearTimeout(this.pinger);
    const old = this.socket;
    this.socket = undefined;
    old?.close();
  }

  private awake(): void {
    clearTimeout(this.asleep);
    this.waking = false;
  }

  private stop(): void {
    this.done = true;
    this.awake();
    clearTimeout(this.retry);
    this.disconnect();
    forgetSeat();
  }

  private fail(problem: Problem): void {
    this.stop();
    this.problem = problem;
    this.room = undefined;
    this.reconnecting = false;
    this.changed();
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

// The seat is remembered for this tab only, so refreshing the page brings you back to the race.
const SEAT_KEY = 'ronin-climb:seat';

function loadSeat(room: string): string | undefined {
  try {
    const [savedRoom, token] = (sessionStorage.getItem(SEAT_KEY) ?? '').split(' ');
    return savedRoom === room ? token : undefined;
  } catch {
    return undefined;
  }
}

function saveSeat(room: string, token: string): void {
  try {
    sessionStorage.setItem(SEAT_KEY, `${room} ${token}`);
  } catch {
    /* storage is blocked: refreshing just won't bring you back */
  }
}

function forgetSeat(): void {
  try {
    sessionStorage.removeItem(SEAT_KEY);
  } catch {
    /* nothing was saved */
  }
}
