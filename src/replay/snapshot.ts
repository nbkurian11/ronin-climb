// A snapshot is one moment of someone's run. The ghost, and later the online rival, are
// drawn from nothing but these. This file knows nothing about Phaser, saving or networks,
// so it can be tested by itself and shared with a server.

/** Everything a ronin can be doing. Add new ones at the END: saved runs store the position in this list. */
export const POSES = ['idle', 'run', 'jump', 'fall', 'land', 'slash', 'dead'] as const;
export type Pose = (typeof POSES)[number];

export interface Snapshot {
  /** Milliseconds since the run started. */
  t: number;
  x: number;
  y: number;
  facing: 1 | -1;
  pose: Pose;
}

/** Anything that can say where a ronin was at a given time: a saved run, or a live connection. */
export interface SnapshotSource {
  /** Undefined means "nothing to show yet". */
  at(t: number): Snapshot | undefined;
}

/** A jump further than this between two snapshots is a respawn, not movement. Falling at top speed is about 45. */
export const TELEPORT_DISTANCE = 150;

/**
 * Where was he at time t? Finds the snapshots on either side and slides between them, so
 * 20 snapshots a second look smooth at any frame rate. Before the first or after the last
 * one, it stays at that end. `list` must be in time order.
 */
export function sampleAt(list: readonly Snapshot[], t: number): Snapshot | undefined {
  if (list.length === 0) return undefined;
  // Binary search for the first snapshot later than t.
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (list[mid].t > t) high = mid;
    else low = mid + 1;
  }
  const before = list[low - 1];
  const after = list[low];
  if (!before) return after;
  if (!after) return before;
  // Never slide across the map after a death: wait, then appear at the lantern.
  if (Math.hypot(after.x - before.x, after.y - before.y) > TELEPORT_DISTANCE) return { ...before, t };
  const k = (t - before.t) / (after.t - before.t);
  return { ...before, t, x: before.x + (after.x - before.x) * k, y: before.y + (after.y - before.y) * k };
}
