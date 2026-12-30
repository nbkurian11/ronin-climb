/**
 * The single player timer. It remembers when the run started and reads the real clock, so slow
 * frames can't make it drift. Adding up frame times would, a little with every frame.
 */
export class RunClock {
  private startedAt: number | undefined; // undefined while it's stopped
  private total = 0;

  /**
   * Call once per frame, with the real time. Returns how much of it belongs to the run. The
   * first frame, and the first one after stop(), start the clock again and add nothing.
   */
  tick(now: number): number {
    const before = this.ms;
    this.startedAt ??= now - before;
    this.total = Math.max(before, now - this.startedAt); // never backwards
    return this.total - before;
  }

  /** Leave out everything until the next tick: the game is paused, or its tab is hidden. */
  stop(): void {
    this.startedAt = undefined;
  }

  /** Time since the run started, without the pauses. */
  get ms(): number {
    return this.total;
  }
}
