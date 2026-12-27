import { sampleAt, type Snapshot, type SnapshotSource } from '../../shared/snapshot';
import { SNAPSHOT_EVERY_MS } from '../replay/pacer';

/** Judge the connection by this many recent snapshots: about 2 seconds. */
const RECENT = 40;
/** A little extra, so ordinary wobble doesn't run us dry. */
const SPARE_MS = 15;
const MAX_DELAY_MS = 700;
/** How fast the delay may change, in ms per ms. At 10% the rival's speed change is hard to see. */
const ADJUST = 0.1;
/** Forget snapshots this far behind what's on screen. */
const KEEP_MS = 1000;

/**
 * The other player's movement, as it arrives. Snapshots come 50 ms apart and a bit
 * unevenly, so we show the rival slightly in the past, where we already have a snapshot on
 * both sides and can slide between them. The gap is as small as the connection allows:
 * it's measured all the time and changed gently.
 */
export class LiveSource implements SnapshotSource {
  private list: Snapshot[] = [];
  private lags: number[] = [];
  private delay: number | undefined;
  private lastAsked = 0;

  /** How far in the past the rival is shown, in ms. */
  get shownDelay(): number {
    return this.delay ?? 0;
  }

  /** @param now race time on this computer when it arrived */
  add(s: Snapshot, now: number): void {
    const newest = this.list[this.list.length - 1];
    if (newest && s.t <= newest.t) return;
    this.list.push(s);
    this.lags.push(now - s.t);
    if (this.lags.length > RECENT) this.lags.shift();
  }

  at(now: number): Snapshot | undefined {
    if (this.list.length === 0) return undefined;
    // Wait long enough for the slowest recent snapshot, plus the gap until the one after it.
    const target = Math.min(MAX_DELAY_MS, Math.max(0, ...this.lags) + SNAPSHOT_EVERY_MS + SPARE_MS);
    const step = Math.max(0, now - this.lastAsked) * ADJUST;
    this.lastAsked = now;
    this.delay = this.delay === undefined ? target : this.delay + Math.max(-step, Math.min(step, target - this.delay));

    const shown = now - this.delay;
    while (this.list.length > 2 && this.list[1].t < shown - KEEP_MS) this.list.shift();
    return sampleAt(this.list, shown);
  }
}
