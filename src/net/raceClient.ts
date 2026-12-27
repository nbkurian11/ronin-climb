import { ServerClock } from './serverClock';
import { LiveSource } from './liveSource';
import { pack, PROTOCOL_VERSION, unpack, type ClientMessage, type ErrorCode, type RoomState, type ServerMessage } from '../../shared/protocol';
import type { Snapshot } from '../../shared/snapshot';

/** Why we're not in a room: something the server said, or no server at all. */
export type Problem = ErrorCode | 'offline';

/** Give up on a first connection after this long. */
const CONNECT_TIMEOUT_MS = 10_000;
const MAX_UNSENT_BYTES = 2_000;

/**
 * One player's connection to a race room. It knows nothing about Phaser: scenes read its
 * fields and get told when something changed.
 */
export class RaceClient {
  room: RoomState | undefined;
  problem: Problem | undefined;
  readonly clock = new ServerClock();
  /** The other player's movement in this race. */
  rival = new LiveSource();

  private socket: WebSocket | undefined;
  private listeners = new Set<() => void>();
  private left = false;
  private pinger: ReturnType<typeof setTimeout> | undefined;

  /** @param join room to join; leave it out to make a new one */
  constructor(
    private url: string,
    private join?: string,
  ) {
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
    if (this.left) return;
    this.send({ type: 'leave' });
    this.left = true;
    clearTimeout(this.pinger);
    this.socket?.close();
    this.listeners.clear();
  }

  private connect(): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    const timeout = setTimeout(() => socket.close(), CONNECT_TIMEOUT_MS);
    socket.onopen = () => {
      clearTimeout(timeout);
      const v = PROTOCOL_VERSION;
      this.send(this.join ? { type: 'join', v, room: this.join } : { type: 'create', v });
      this.ping(5);
    };
    socket.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMessage);
    socket.onclose = () => {
      clearTimeout(timeout);
      clearTimeout(this.pinger);
      if (this.left || this.socket !== socket) return;
      this.fail(this.problem ?? 'offline');
    };
  }

  private receive(m: ServerMessage): void {
    if (m.type === 'pong') return this.clock.learn(m.t, m.now, performance.now());
    if (m.type === 'pos') return this.rival.add(unpack(m.s), this.raceTime() ?? 0);
    if (m.type === 'room') {
      if (m.startAt !== this.room?.startAt) this.rival = new LiveSource(); // a new race
      this.room = m;
    }
    else if (m.type === 'error') return this.fail(m.code);
    this.changed();
  }

  /** A few quick pings to match clocks early, then one every 2 seconds. */
  private ping(quick: number): void {
    this.send({ type: 'ping', t: performance.now() });
    this.pinger = setTimeout(() => this.ping(quick - 1), quick > 0 ? 200 : 2000);
  }

  private send(m: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  private fail(problem: Problem): void {
    this.problem = problem;
    this.room = undefined;
    this.changed();
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
