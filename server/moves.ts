import { TUNING } from '../src/config/tuning.ts';
import { LEVEL_1, TILE } from '../src/levels/level1.ts';
import type { Snapshot } from '../shared/snapshot.ts';

// Is this movement possible? Each player runs their own game, so the server can't know
// everything, but it can refuse teleporting, time travel and finishing far from the gate.

type Spot = { x: number; y: number };

/** The middle of a ronin standing on a level tile. */
function find(letter: string): Spot[] {
  return LEVEL_1.flatMap((row, r) =>
    [...row].flatMap((ch, c) => (ch === letter ? [{ x: (c + 0.5) * TILE, y: (r + 1) * TILE - 20 }] : [])),
  );
}
const [START] = find('P');
const LANTERNS = find('C');
const [GATE] = find('F');

/** The fastest he can really go in each direction, in pixels per ms, straight from the game's own numbers. */
const SPEED = { side: TUNING.runSpeed / 1000, up: TUNING.jumpVelocity / 1000, down: TUNING.maxFallSpeed / 1000 };
/**
 * Extra pixels allowed, for one message and also for a whole second of them. Recorded races need 1.
 * The worst possible case is about 9: positions and times are rounded, and the gate can be
 * touched one physics step before it's drawn.
 */
const SLACK = 10;
/** Look back this far, so using the extra again and again doesn't add up. */
const WINDOW_MS = 1000;
/** Appearing this close to a lantern or the start counts as being there: he may have moved since. */
const NEARBY = 40;
/** This many impossible moves can't be bad luck: a second's worth. The run no longer counts. */
const MAX_TOO_FAST = 20;
/** A player's clock may seem this far ahead, because clocks are matched through a laggy connection. */
export const CLOCK_SLACK_MS = 500;

const near = (a: Spot, b: Spot, distance: number) => Math.abs(a.x - b.x) <= distance && Math.abs(a.y - b.y) <= distance;

/** Could he get from one spot to another in this time? */
const inReach = (from: Spot, to: Spot, ms: number) =>
  Math.abs(to.x - from.x) <= ms * SPEED.side + SLACK && from.y - to.y <= ms * SPEED.up + SLACK && to.y - from.y <= ms * SPEED.down + SLACK;

/** You finish by touching the gate's opening at any height. This is how far above the ground that can be. */
const OPENING = 80;

/** Close enough to the gate to have walked, jumped or fallen into it. */
const isAtGate = (s: Snapshot): boolean => Math.abs(s.x - GATE.x) <= 60 && s.y >= GATE.y - 110 && s.y <= GATE.y + 30;

/** How far someone has gone in each direction, added up, by a certain time. */
interface Mark {
  t: number;
  side: number;
  up: number;
  down: number;
}

/** Follows one player through one race, and judges each new position. */
export class Track {
  /** The last position we believed. */
  last: Snapshot | null = null;
  private marks: Mark[] = [{ t: -1, side: 0, up: 0, down: 0 }]; // the last second, oldest first
  private highest = START.y;
  private tooFast = 0;

  /** Believe this position, or refuse it and stay where we were. */
  move(next: Snapshot, raceTime: number): boolean {
    if (next.t > raceTime + CLOCK_SLACK_MS || next.t <= this.marks[this.marks.length - 1].t) return false;
    if (this.walk(next) || this.appear(next)) {
      this.last = next;
      this.highest = Math.min(this.highest, next.y);
      return true;
    }
    this.tooFast++;
    return false;
  }

  /**
   * Is this finish possible? The game sends it as standing on the ground, even if you touched the
   * gate in mid-air. Judging that drop as movement would look like a teleport, so what counts is
   * whether you could have reached the opening. This is no help to a cheat: they could always
   * send that spot in the opening themselves, and it would pass the same check.
   */
  finish(next: Snapshot, raceTime: number): boolean {
    if (!isAtGate(next) || this.tooFast >= MAX_TOO_FAST) return false;
    const { last } = this;
    if (last?.t === next.t) return isAtGate(last); // the same moment, sent twice
    const touched = last ? Math.min(Math.max(last.y, GATE.y - OPENING), GATE.y) : next.y;
    if (!this.move({ ...next, y: touched }, raceTime)) return false;
    this.last = next;
    return true;
  }

  /** Ordinary movement: not too far since the last message, nor since any other in the last second. */
  private walk(next: Snapshot): boolean {
    const from = this.last ?? START;
    const latest = this.marks[this.marks.length - 1];
    const mark = {
      t: next.t,
      side: latest.side + Math.abs(next.x - from.x),
      up: latest.up + Math.max(0, from.y - next.y),
      down: latest.down + Math.max(0, next.y - from.y),
    };
    const possible = this.marks.every((m) => (['side', 'up', 'down'] as const).every((way) => mark[way] - m[way] <= (mark.t - m.t) * SPEED[way] + SLACK));
    if (possible) this.marks = [...this.marks.filter((m) => next.t - m.t <= WINDOW_MS), mark];
    return possible;
  }

  /** Being somewhere else all at once, which is only possible at the start or at a lantern. */
  private appear(next: Snapshot): boolean {
    const { last } = this;
    const gap = next.t - (last?.t ?? 0);
    // Going back to the start is always allowed: a refreshed page begins there, and it's never an advantage.
    let possible = near(next, START, NEARBY);
    // After dying. If the connection was down, we may have missed the death, and some running since.
    const sinceRespawn = last?.pose === 'dead' ? gap : gap - TUNING.respawnDelayMs;
    if (last && sinceRespawn > 0)
      possible ||= LANTERNS.some((l) => {
        const reached = l.y >= this.highest - NEARBY || inReach(last, l, gap); // no skipping ahead to a higher one
        return reached && (near(next, l, NEARBY) || inReach(l, next, sinceRespawn));
      });
    if (possible) this.marks = [{ t: next.t, side: 0, up: 0, down: 0 }];
    return possible;
  }
}
