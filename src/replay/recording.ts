import { POSES, sampleAt, type Snapshot, type SnapshotSource } from '../../shared/snapshot';

/** Time between snapshots: 20 a second. Online racing sends at the same rate. */
export const SNAPSHOT_EVERY_MS = 50;
/** Stop recording after 10 minutes, so a forgotten tab can't fill up the browser's storage. */
const MAX_SNAPSHOTS = (10 * 60 * 1000) / SNAPSHOT_EVERY_MS;

/** A finished run that can be played back. */
export class Recording implements SnapshotSource {
  constructor(readonly snapshots: readonly Snapshot[]) {}

  /** How long the run took, in milliseconds. */
  get duration(): number {
    return this.snapshots[this.snapshots.length - 1]?.t ?? 0;
  }

  at(t: number): Snapshot | undefined {
    return sampleAt(this.snapshots, t);
  }
}

/** Collects snapshots while you play. */
export class Recorder {
  private list: Snapshot[] = [];
  private nextAt = 0;
  private full = false;

  /** Call every frame. Keeps one snapshot per SNAPSHOT_EVERY_MS and ignores the rest. */
  add(now: Snapshot): void {
    if (now.t >= this.nextAt) this.keep(now);
  }

  /** End the run exactly here. Undefined if it was too long to keep whole. */
  finish(last: Snapshot): Recording | undefined {
    this.keep(last);
    return this.full ? undefined : new Recording(this.list);
  }

  private keep(s: Snapshot): void {
    const previous = this.list[this.list.length - 1];
    if (previous && s.t <= previous.t) return; // times must always go up
    if (this.list.length >= MAX_SNAPSHOTS) this.full = true;
    if (this.full) return;
    this.list.push(s);
    // Aim for the next multiple of 50 ms. Counting from s.t instead would add each frame's
    // lateness to the next wait, and at 60 fps you'd get 15 a second, not 20.
    this.nextAt = (Math.floor(s.t / SNAPSHOT_EVERY_MS) + 1) * SNAPSHOT_EVERY_MS;
  }
}

// --- Saving as text ---
// Four whole numbers per snapshot: milliseconds since the previous one, x, y, and
// pose + direction packed together. A 40 second run is about 12 KB.
const FORMAT = 1;
const FIELDS = 4;

export function encode(recording: Recording): string {
  let previous = 0;
  const n = recording.snapshots.flatMap((s) => {
    const t = Math.round(s.t);
    const step = t - previous;
    previous = t;
    return [step, Math.round(s.x), Math.round(s.y), POSES.indexOf(s.pose) * 2 + (s.facing === 1 ? 1 : 0)];
  });
  return JSON.stringify({ format: FORMAT, n });
}

/** Read a saved run. Saved data can be old, cut short or edited, so anything odd returns undefined. */
export function decode(saved: string): Recording | undefined {
  let data: unknown;
  try {
    data = JSON.parse(saved);
  } catch {
    return undefined;
  }
  if (typeof data !== 'object' || data === null) return undefined;
  const { format, n } = data as { format?: unknown; n?: unknown };
  if (format !== FORMAT || !Array.isArray(n)) return undefined;
  if (n.length === 0 || n.length % FIELDS !== 0 || n.length > MAX_SNAPSHOTS * FIELDS) return undefined;
  if (!n.every((v) => Number.isSafeInteger(v))) return undefined;

  const list: Snapshot[] = [];
  let t = 0;
  for (let i = 0; i < n.length; i += FIELDS) {
    const [step, x, y, packed] = n.slice(i, i + FIELDS) as number[];
    const pose = POSES[packed >> 1];
    if (step < 0 || packed < 0 || !pose) return undefined;
    t += step;
    list.push({ t, x, y, facing: packed & 1 ? 1 : -1, pose });
  }
  return new Recording(list);
}
