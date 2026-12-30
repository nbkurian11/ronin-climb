/** Widest canvas allowed, best first. Nobody can see more than 4K; every computer managed 1920. */
const WIDTHS = [3840, 2560, 1920];
/** Judge this many frames at a time: about 2 seconds. */
const ROUND = 120;
/** A frame this long was missed on a 60 Hz screen. */
const LATE_MS = 25;
/** This many late frames is a bad round. Two bad rounds in a row can't be a passing hiccup. */
const TOO_MANY = 5;

/**
 * A sharp picture on a big screen has up to four times the pixels, which some graphics chips
 * can't keep up with. Smooth matters more than sharp, so this lowers the limit if frames come late.
 */
export class SpeedGuard {
  private level = 0;
  private frames = 0;
  private late = 0;
  private badRounds = 0;

  get maxWidth(): number {
    return WIDTHS[this.level];
  }

  /** Call for each frame. True means the limit was just lowered. */
  add(gapMs: number, canvasWidth: number): boolean {
    if (gapMs > 250) return false; // loading, or the tab was hidden
    if (gapMs > LATE_MS) this.late++;
    if (++this.frames < ROUND) return false;
    this.badRounds = this.late >= TOO_MANY ? this.badRounds + 1 : 0;
    this.frames = this.late = 0;
    if (this.badRounds < 2) return false;
    this.badRounds = 0;
    // A smaller canvas only helps if this one is bigger than the next limit.
    const next = WIDTHS.findIndex((w, i) => i > this.level && w < canvasWidth);
    if (next < 0) return false;
    this.level = next;
    return true;
  }
}
