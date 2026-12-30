// The game moves in small, equal steps, and the screen draws whenever it likes. That way a jump
// is the same on every computer, and the screen's refresh rate can't change how the game plays.

/** One step of movement: 120 a second, which is two for each frame of an ordinary 60 Hz screen. */
export const STEP_MS = 1000 / 120;
/** After a freeze, catch up by this much at most, so he can't run into something you never saw. */
const MAX_CATCH_UP_MS = 100;

export class Steps {
  private left = 0; // time that has passed but isn't a whole step yet

  /** How many steps to take for a frame that took this long. */
  advance(deltaMs: number): number {
    this.left += Math.min(deltaMs, MAX_CATCH_UP_MS);
    const steps = Math.floor(this.left / STEP_MS + 1e-6); // the tiny extra stops rounding from losing a step
    this.left = Math.max(0, this.left - steps * STEP_MS);
    return steps;
  }

  /** How far we are into the next step, from 0 to 1. */
  get part(): number {
    return this.left / STEP_MS;
  }
}

interface Movable {
  x: number;
  y: number;
}

/** Moving further than this in one step is a respawn, not movement. Falling at top speed is about 8. */
const JUMP_CUT = 50;

/**
 * Draws things between their last two steps, so they glide evenly even when a frame doesn't
 * line up with a step. Outside of a step, x and y are where he's DRAWN, at most one step behind.
 */
export class Glide {
  private seen = new Map<Movable, { before: Movable; now: Movable; drawn: Movable }>();

  /** Before stepping: put everything back where it really is. */
  restore(): void {
    for (const [o, { now, drawn }] of this.seen) {
      if (o.x === drawn.x && o.y === drawn.y) (o.x = now.x), (o.y = now.y);
      else this.seen.delete(o); // something else moved it, like a respawn: that's where it is now
    }
  }

  /** Before each step. */
  mark(things: readonly Movable[]): void {
    for (const o of this.seen.keys()) if (!things.includes(o)) this.seen.delete(o);
    for (const o of things) {
      const here = { x: o.x, y: o.y };
      const known = this.seen.get(o);
      if (known) known.before = here;
      else this.seen.set(o, { before: here, now: here, drawn: here });
    }
  }

  /** After stepping: draw everything `part` of the way from the step before to the latest one. */
  show(part: number, stepped: boolean): void {
    for (const [o, s] of this.seen) {
      if (stepped) s.now = { x: o.x, y: o.y };
      const { before, now } = s;
      if (Math.hypot(now.x - before.x, now.y - before.y) > JUMP_CUT) s.before = now;
      o.x = s.before.x + (now.x - s.before.x) * part;
      o.y = s.before.y + (now.y - s.before.y) * part;
      s.drawn = { x: o.x, y: o.y };
    }
  }
}
