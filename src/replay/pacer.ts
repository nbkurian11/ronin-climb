/** Time between snapshots: 20 a second, for recording and for online racing. */
export const SNAPSHOT_EVERY_MS = 50;

/** Says when the next snapshot is due. */
export class Pacer {
  private nextAt = 0;

  due(t: number): boolean {
    if (t < this.nextAt) return false;
    // Aim for the next multiple of 50 ms. Counting from t instead would add each frame's
    // lateness to the next wait, and at 60 fps you'd get 15 a second, not 20.
    this.nextAt = (Math.floor(t / SNAPSHOT_EVERY_MS) + 1) * SNAPSHOT_EVERY_MS;
    return true;
  }
}
