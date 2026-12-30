/** Collects how long frames took, and sums up the recent ones. */
export class FrameStats {
  private frames: { gap: number; work: number }[] = [];

  /** @param keep how many recent frames count: about 5 seconds at 60 fps */
  constructor(private keep = 300) {}

  /** @param gap time since the last frame. @param work how much of it the game's own code used */
  add(gap: number, work: number): void {
    this.frames.push({ gap, work });
    if (this.frames.length > this.keep) this.frames.shift();
  }

  /** Slowest 1%: the average of the slowest frames, as fps. That's what a stutter feels like. */
  get summary(): { fps: number; slowest: number; gap: number; work: number } | undefined {
    if (this.frames.length === 0) return undefined;
    const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
    const gap = mean(this.frames.map((f) => f.gap));
    const worst = this.frames.map((f) => f.gap).sort((a, b) => b - a).slice(0, Math.ceil(this.frames.length / 100));
    return { fps: 1000 / gap, slowest: 1000 / mean(worst), gap, work: mean(this.frames.map((f) => f.work)) };
  }
}
