import { POSES, type Snapshot } from './snapshot.ts';

// Every message the game and the race server can send each other. Both sides import this
// file, so they can't disagree. The server must never trust what arrives, so
// readClientMessage() checks every field before anything else sees it.

/**
 * Raise this when messages change, or when the server judges them differently, so an old open tab
 * gets "please refresh", not odd bugs. 2: each position is sent with the time of its own frame.
 */
export const PROTOCOL_VERSION = 2;

export const LIMITS = {
  /** Largest message the server accepts. Real ones are under 100 bytes. */
  messageBytes: 1024,
  /** Steady messages per second for one player. A normal race sends about 21. */
  messagesPerSecond: 40,
  /** Extra messages allowed at once, because a network hiccup delivers a pile together. */
  messageBurst: 100,
  /** How long a dropped player can come back. */
  reconnectMs: 15_000,
  /** Time between "both ready" and "go". */
  countdownMs: 4_000,
} as const;

/** Room codes leave out letters and digits that look alike (0/O, 1/I/L). */
export const ROOM_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_LENGTH = 6;

/** A snapshot as four whole numbers: time, x, y, and pose + direction packed together. */
export type PackedSnapshot = [t: number, x: number, y: number, look: number];

/** 0 = the player who made the room, 1 = the one who joined. */
export type Seat = 0 | 1;

export type ClientMessage =
  | { type: 'create'; v: number }
  | { type: 'join'; v: number; room: string }
  | { type: 'resume'; v: number; room: string; token: string }
  | { type: 'ready' }
  | { type: 'pos'; s: PackedSnapshot }
  | { type: 'finish'; s: PackedSnapshot }
  | { type: 'ping'; t: number }
  | { type: 'leave' };

export type ErrorCode = 'version' | 'not-found' | 'full' | 'busy' | 'bad-message' | 'too-fast' | 'replaced';
export type RivalState = 'none' | 'here' | 'away';

/** Everything a player needs to draw the room, sent whenever something about it changes. */
export interface RoomState {
  type: 'room';
  room: string;
  you: Seat;
  rival: RivalState;
  ready: [boolean, boolean];
  /** Server time when the current race starts or started; null when there's no race. */
  startAt: number | null;
  /** Finish times in ms by seat; null = not finished. */
  times: [number | null, number | null];
  /**
   * Set once the race is over. 'draw' is only for exactly equal times. null = no winner: nobody
   * finished, or someone's finish couldn't be checked.
   */
  result: { winner: Seat | 'draw' | null } | null;
}

export type ServerMessage =
  | RoomState
  /** Your private key for coming back after a dropped connection. */
  | { type: 'welcome'; room: string; token: string }
  | { type: 'pos'; s: PackedSnapshot }
  | { type: 'pong'; t: number; now: number }
  | { type: 'error'; code: ErrorCode };

export function pack(s: Snapshot): PackedSnapshot {
  return [Math.round(s.t), Math.round(s.x), Math.round(s.y), POSES.indexOf(s.pose) * 2 + (s.facing === 1 ? 1 : 0)];
}

export function unpack([t, x, y, look]: PackedSnapshot): Snapshot {
  return { t, x, y, facing: look & 1 ? 1 : -1, pose: POSES[look >> 1] };
}

const whole = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** An hour of race time, and more pixels than the level has. */
const MAX_TIME = 3_600_000;
const MAX_POSITION = 10_000;

function isPacked(v: unknown): v is PackedSnapshot {
  return (
    Array.isArray(v) &&
    v.length === 4 &&
    whole(v[0], 0, MAX_TIME) &&
    whole(v[1], 0, MAX_POSITION) &&
    whole(v[2], -MAX_POSITION, MAX_POSITION) &&
    whole(v[3], 0, POSES.length * 2 - 1)
  );
}

const ROOM_PATTERN = new RegExp(`^[${ROOM_LETTERS}]{${ROOM_LENGTH}}$`);
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;
export const isRoomCode = (v: unknown): v is string => typeof v === 'string' && ROOM_PATTERN.test(v);

/**
 * Turn raw text from a player into a message, or undefined if anything about it is wrong.
 * It builds a NEW object from the checked fields, so extra fields never get any further.
 */
export function readClientMessage(raw: string): ClientMessage | undefined {
  let m: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;
    m = parsed as Record<string, unknown>;
  } catch {
    return undefined;
  }
  const { type, v, room, token, s, t } = m;
  switch (type) {
    case 'create':
      return whole(v, 0, 1e6) ? { type, v } : undefined;
    case 'join':
      return whole(v, 0, 1e6) && isRoomCode(room) ? { type, v, room } : undefined;
    case 'resume':
      return whole(v, 0, 1e6) && isRoomCode(room) && typeof token === 'string' && TOKEN_PATTERN.test(token)
        ? { type, v, room, token }
        : undefined;
    case 'pos':
    case 'finish':
      return isPacked(s) ? { type, s: [s[0], s[1], s[2], s[3]] } : undefined;
    case 'ping':
      return typeof t === 'number' && Number.isFinite(t) ? { type, t } : undefined;
    case 'ready':
    case 'leave':
      return { type };
    default:
      return undefined;
  }
}
