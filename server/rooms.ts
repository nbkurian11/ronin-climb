import { randomBytes, randomInt } from 'node:crypto';
import {
  LIMITS, PROTOCOL_VERSION, ROOM_LENGTH, ROOM_LETTERS, unpack,
  type ClientMessage, type ErrorCode, type PackedSnapshot, type RivalState, type RoomState, type Seat, type ServerMessage,
} from '../shared/protocol.ts';
import type { Snapshot } from '../shared/snapshot.ts';
import { isPossible } from './moves.ts';

// The rules of a race room. There's no networking in here: a Connection is anything that can
// be sent messages, and the clock is passed in, so tests can run a whole race in no time.

export interface Connection {
  send(message: ServerMessage): void;
  /** Tell them why, then hang up. */
  close(code: ErrorCode): void;
}

interface Player {
  token: string;
  connection: Connection | null;
  ready: boolean;
  /** Where they were last, if they've moved in this race. */
  last: Snapshot | null;
}

interface Room {
  code: string;
  players: [Player | null, Player | null];
  /** Server time of "go" for the current race, or null in the lobby. */
  startAt: number | null;
  lastActive: number;
}

const MAX_ROOMS = 200;
/** Rooms where nothing happens for this long are closed. */
const IDLE_ROOM_MS = 30 * 60_000;
const SEATS: Seat[] = [0, 1];
const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export class Rooms {
  private rooms = new Map<string, Room>();
  private where = new Map<Connection, { room: Room; seat: Seat }>();
  private now: () => number;

  constructor(now: () => number) {
    this.now = now;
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
      return; // anything else makes no sense outside a room
    }
    at.room.lastActive = this.now();
    if (m.type === 'leave') this.remove(at.room, at.seat);
    else if (m.type === 'ready') this.ready(at.room, at.seat);
    else if (m.type === 'pos') this.move(at.room, at.seat, m.s);
  }

  /** The connection is gone, for whatever reason. */
  disconnected(connection: Connection): void {
    const at = this.where.get(connection);
    if (at) this.remove(at.room, at.seat);
  }

  /** Call a few times a second. Everything that happens because time passed is in here. */
  tick(): void {
    for (const room of this.rooms.values())
      if (this.now() - room.lastActive > IDLE_ROOM_MS) for (const seat of SEATS) this.remove(room, seat, 'not-found');
  }

  private create(from: Connection): void {
    if (this.rooms.size >= MAX_ROOMS) return from.close('busy');
    let code: string;
    do {
      code = Array.from({ length: ROOM_LENGTH }, () => ROOM_LETTERS[randomInt(ROOM_LETTERS.length)]).join('');
    } while (this.rooms.has(code));
    const room: Room = { code, players: [null, null], startAt: null, lastActive: this.now() };
    this.rooms.set(code, room);
    this.sit(from, room, 0);
  }

  private join(from: Connection, code: string): void {
    const room = this.rooms.get(code);
    if (!room) return from.close('not-found');
    const seat = SEATS.find((s) => !room.players[s]);
    if (seat === undefined || room.startAt !== null) return from.close('full');
    this.sit(from, room, seat);
  }

  private sit(from: Connection, room: Room, seat: Seat): void {
    const token = randomBytes(16).toString('base64url'); // 22 characters, impossible to guess
    room.players[seat] = { token, connection: from, ready: false, last: null };
    room.lastActive = this.now();
    this.where.set(from, { room, seat });
    from.send({ type: 'welcome', room: room.code, token });
    this.announce(room);
  }

  private ready(room: Room, seat: Seat): void {
    if (room.startAt !== null) return;
    const me = room.players[seat]!;
    const rival = room.players[other(seat)];
    if (!rival?.connection) return; // nobody to race
    me.ready = true;
    if (rival.ready) {
      room.startAt = this.now() + LIMITS.countdownMs;
      for (const p of [me, rival]) {
        p.ready = false;
        p.last = null;
      }
    }
    this.announce(room);
  }

  /** Check a movement and pass it straight on. Impossible ones are dropped. */
  private move(room: Room, seat: Seat, s: PackedSnapshot): void {
    if (room.startAt === null) return;
    const me = room.players[seat]!;
    const next = unpack(s);
    if (!isPossible(me.last, next, this.now() - room.startAt)) return;
    me.last = next;
    room.players[other(seat)]?.connection?.send({ type: 'pos', s });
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
    if (room.startAt !== null && this.now() < room.startAt) room.startAt = null; // left during the countdown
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
      times: [null, null],
      result: null,
    };
  }
}
