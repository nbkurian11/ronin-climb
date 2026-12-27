import { randomBytes, randomInt } from 'node:crypto';
import {
  LIMITS, PROTOCOL_VERSION, ROOM_LENGTH, ROOM_LETTERS, pack, unpack,
  type ClientMessage, type ErrorCode, type PackedSnapshot, type RivalState, type RoomState, type Seat, type ServerMessage,
} from '../shared/protocol.ts';
import type { Snapshot } from '../shared/snapshot.ts';
import { isPossible, isPossibleFinish } from './moves.ts';

// The rules of a race room. There's no networking in here: a Connection is anything that can
// be sent messages, and the clock is passed in, so tests can run a whole race in no time.

export interface Connection {
  send(message: ServerMessage): void;
  /** Tell them why, then hang up. */
  close(code: ErrorCode): void;
}

interface Player {
  token: string;
  /** null while their connection is lost. */
  connection: Connection | null;
  /** Server time when it was lost. */
  awaySince: number;
  ready: boolean;
  /** Where they were last, if they've moved in this race. */
  last: Snapshot | null;
}

interface Room {
  code: string;
  players: [Player | null, Player | null];
  /** Server time of "go" for the current race, or null in the lobby. */
  startAt: number | null;
  times: RoomState['times'];
  /** Server time when each player's finish was first refused, unless something later was accepted. */
  refused: [number | null, number | null];
  result: RoomState['result'];
  lastActive: number;
}

const MAX_ROOMS = 200;
/** Rooms where nothing happens for this long are closed. */
const IDLE_ROOM_MS = 30 * 60_000;
/** Once someone has finished, the other player has this long. */
const AFTER_FIRST_MS = 3 * 60_000;
/** A refused finish has this long to come right, since the game keeps sending it. Then nobody wins. */
const REFUSED_MS = 4_000;
/** No race goes on longer than this. */
const LONGEST_RACE_MS = 15 * 60_000;
const SEATS: Seat[] = [0, 1];
const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

const isRacing = (room: Room) => room.startAt !== null && room.result === null;

export class Rooms {
  private rooms = new Map<string, Room>();
  private where = new Map<Connection, { room: Room; seat: Seat }>();
  private now: () => number;
  private log: (line: string) => void;

  /** @param log told when a finish is refused, so the server's log can explain a race with no winner */
  constructor(now: () => number, log: (line: string) => void = () => {}) {
    this.now = now;
    this.log = log;
  }

  get count(): number {
    return this.rooms.size;
  }

  /** Is this connection in a room? The server hangs up on ones that never join. */
  has(connection: Connection): boolean {
    return this.where.has(connection);
  }

  handle(from: Connection, m: ClientMessage): void {
    if (m.type === 'ping') return from.send({ type: 'pong', t: m.t, now: this.now() });
    if ('v' in m && m.v !== PROTOCOL_VERSION) return from.close('version');

    const at = this.where.get(from);
    if (!at) {
      if (m.type === 'create') this.create(from);
      else if (m.type === 'join') this.join(from, m.room);
      else if (m.type === 'resume') this.resume(from, m.room, m.token);
      return; // anything else makes no sense outside a room
    }
    at.room.lastActive = this.now();
    if (m.type === 'leave') this.remove(at.room, at.seat);
    else if (m.type === 'ready') this.ready(at.room, at.seat);
    else if (m.type === 'pos') this.move(at.room, at.seat, m.s);
    else if (m.type === 'finish') this.finish(at.room, at.seat, m.s);
  }

  /**
   * The connection is gone. Their seat is kept for a while in case they come back,
   * unless it's `forGood`, which is for people we threw out.
   */
  disconnected(connection: Connection, forGood = false): void {
    const at = this.where.get(connection);
    if (!at) return;
    if (forGood) return this.remove(at.room, at.seat);
    this.where.delete(connection);
    const player = at.room.players[at.seat]!;
    player.connection = null;
    player.awaySince = this.now();
    player.ready = false;
    this.announce(at.room);
  }

  /** Call a few times a second. Everything that happens because time passed is in here. */
  tick(): void {
    for (const room of this.rooms.values()) {
      for (const seat of SEATS) {
        const player = room.players[seat];
        if (player && !player.connection && this.now() - player.awaySince > LIMITS.reconnectMs) this.remove(room, seat);
      }
      if (isRacing(room)) {
        const raceTime = this.now() - room.startAt!;
        const first = Math.min(...SEATS.map((s) => room.times[s] ?? (room.refused[s] ?? Infinity) - room.startAt!));
        this.settle(room, raceTime > Math.min(LONGEST_RACE_MS, first + AFTER_FIRST_MS));
      }
      if (this.now() - room.lastActive > IDLE_ROOM_MS) for (const seat of SEATS) this.remove(room, seat, 'not-found');
    }
  }

  private create(from: Connection): void {
    if (this.rooms.size >= MAX_ROOMS) return from.close('busy');
    let code: string;
    do {
      code = Array.from({ length: ROOM_LENGTH }, () => ROOM_LETTERS[randomInt(ROOM_LETTERS.length)]).join('');
    } while (this.rooms.has(code));
    const room: Room = { code, players: [null, null], startAt: null, times: [null, null], refused: [null, null], result: null, lastActive: this.now() };
    this.rooms.set(code, room);
    this.sit(from, room, 0);
  }

  private join(from: Connection, code: string): void {
    const room = this.rooms.get(code);
    if (!room) return from.close('not-found');
    const seat = SEATS.find((s) => !room.players[s]);
    if (seat === undefined || isRacing(room)) return from.close('full');
    this.sit(from, room, seat);
  }

  /** Come back to a seat after a dropped connection or a refreshed page. */
  private resume(from: Connection, code: string, token: string): void {
    const room = this.rooms.get(code);
    const seat = SEATS.find((s) => room?.players[s]?.token === token);
    if (!room || seat === undefined) return from.close('not-found');
    const player = room.players[seat]!;
    const old = player.connection; // still there if we hadn't noticed the drop yet
    if (old) this.where.delete(old);
    player.connection = from;
    this.where.set(from, { room, seat });
    old?.close('replaced');
    from.send({ type: 'welcome', room: room.code, token });
    this.announce(room);
    const rival = room.players[other(seat)];
    if (isRacing(room) && rival?.last) from.send({ type: 'pos', s: pack(rival.last) });
  }

  private sit(from: Connection, room: Room, seat: Seat): void {
    const token = randomBytes(16).toString('base64url'); // 22 characters, impossible to guess
    room.players[seat] = { token, connection: from, awaySince: 0, ready: false, last: null };
    room.lastActive = this.now();
    this.where.set(from, { room, seat });
    from.send({ type: 'welcome', room: room.code, token });
    this.announce(room);
  }

  private ready(room: Room, seat: Seat): void {
    if (isRacing(room)) return;
    const me = room.players[seat]!;
    const rival = room.players[other(seat)];
    if (!rival?.connection) return; // nobody to race
    me.ready = true;
    if (rival.ready) {
      room.startAt = this.now() + LIMITS.countdownMs;
      room.times = [null, null];
      room.refused = [null, null];
      room.result = null;
      for (const p of [me, rival]) {
        p.ready = false;
        p.last = null;
      }
    }
    this.announce(room);
  }

  /** Check a movement and pass it straight on. Impossible ones are dropped. */
  private move(room: Room, seat: Seat, s: PackedSnapshot): void {
    if (!isRacing(room) || room.times[seat] !== null) return;
    const me = room.players[seat]!;
    const next = unpack(s);
    if (!isPossible(me.last, next, this.now() - room.startAt!)) return;
    me.last = next;
    room.refused[seat] = null; // still climbing after all
    room.players[other(seat)]?.connection?.send({ type: 'pos', s });
  }

  /** The finish is a movement too: it has to be possible, and it has to end at the gate. */
  private finish(room: Room, seat: Seat, s: PackedSnapshot): void {
    if (!isRacing(room) || room.times[seat] !== null) return;
    const me = room.players[seat]!;
    const next = unpack(s);
    const raceTime = this.now() - room.startAt!;
    if (isPossibleFinish(me.last, next, raceTime)) {
      me.last = next;
      room.times[seat] = next.t;
      room.refused[seat] = null;
      room.players[other(seat)]?.connection?.send({ type: 'pos', s });
      this.announce(room);
    } else if (room.refused[seat] === null) {
      // Never keep this quiet: both players would wait for a result that can't come.
      room.refused[seat] = this.now();
      const last = me.last ? pack(me.last).join(' ') : 'none';
      this.log(`Finish refused: seat ${seat}, sent ${s.join(' ')}, last position ${last}, race time ${Math.round(raceTime)}`);
    }
    this.settle(room, false);
  }

  /** End the race if everyone still here is done, or if time is up. */
  private settle(room: Room, timeUp: boolean): void {
    if (!isRacing(room)) return;
    const { times, refused } = room;
    const isDone = (seat: Seat) =>
      !room.players[seat] || times[seat] !== null || this.now() - (refused[seat] ?? Infinity) > REFUSED_MS;
    if (!timeUp && !SEATS.every(isDone)) return;
    const [a, b] = times.map((t) => t ?? Infinity);
    // Someone says they finished, but we couldn't check it. Naming a winner would be a guess.
    const unsure = SEATS.some((seat) => refused[seat] !== null);
    // Times are each player's own, so lag never decides a race.
    room.result = { winner: unsure || (a === b && a === Infinity) ? null : a === b ? 'draw' : a < b ? 0 : 1 };
    this.announce(room);
  }

  private remove(room: Room, seat: Seat, why?: ErrorCode): void {
    const player = room.players[seat];
    if (!player) return;
    room.players[seat] = null;
    if (player.connection) {
      this.where.delete(player.connection);
      if (why) player.connection.close(why);
    }
    if (!room.players[0] && !room.players[1]) return void this.rooms.delete(room.code);
    const rival = room.players[other(seat)]!;
    rival.ready = false;
    if (room.startAt !== null && this.now() < room.startAt) room.startAt = null; // left during the countdown: call it off
    else this.settle(room, false); // left mid race: the other one can finish alone
    this.announce(room);
  }

  /** Send both players the current state of the room, each from their own side. */
  private announce(room: Room): void {
    for (const seat of SEATS) room.players[seat]?.connection?.send(this.stateFor(room, seat));
  }

  private stateFor(room: Room, you: Seat): RoomState {
    const rival = room.players[other(you)];
    const state: RivalState = !rival ? 'none' : rival.connection ? 'here' : 'away';
    return {
      type: 'room',
      room: room.code,
      you,
      rival: state,
      ready: [room.players[0]?.ready ?? false, room.players[1]?.ready ?? false],
      startAt: room.startAt,
      times: [...room.times],
      result: room.result,
    };
  }
}
