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

/** Falling at top speed while running is about 0.95 pixels per ms. */
const TOP_SPEED = 1.1;
/** Allowance for rounding, and for time measured on different frames. */
const SLACK = 40;
/** A player's clock may seem this far ahead, because clocks are matched through a laggy connection. */
export const CLOCK_SLACK_MS = 500;

const near = (a: Spot, b: Spot, distance: number) => Math.abs(a.x - b.x) <= distance && Math.abs(a.y - b.y) <= distance;

export function isPossible(before: Snapshot | null, next: Snapshot, raceTime: number): boolean {
  if (next.t > raceTime + CLOCK_SLACK_MS) return false;
  if (before && next.t <= before.t) return false;
  // Going back to the start is always allowed: a refreshed page begins there, and it's never an advantage.
  if (near(next, START, SLACK)) return true;
  if (!before) return Math.hypot(next.x - START.x, next.y - START.y) <= next.t * TOP_SPEED + SLACK;
  if (before.pose === 'dead' && LANTERNS.some((l) => near(next, l, SLACK))) return true;
  return Math.hypot(next.x - before.x, next.y - before.y) <= (next.t - before.t) * TOP_SPEED + SLACK;
}

/** Close enough to the gate to have walked, jumped or fallen into it. */
export const isAtGate = (s: Snapshot): boolean => Math.abs(s.x - GATE.x) <= 60 && s.y >= GATE.y - 110 && s.y <= GATE.y + 30;
