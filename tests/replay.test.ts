import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBestRun, offerBestRun } from '../src/replay/bestRun';
import { decode, encode, Recorder, Recording } from '../src/replay/recording';
import { SNAPSHOT_EVERY_MS } from '../src/replay/pacer';
import { POSES, sampleAt, type Snapshot } from '../shared/snapshot';

const snap = (t: number, x = 0, y = 0, more: Partial<Snapshot> = {}): Snapshot => ({ t, x, y, facing: 1, pose: 'run', ...more });

describe('sampleAt', () => {
  const list = [snap(0, 0, 100), snap(50, 10, 80, { pose: 'jump' }), snap(100, 20, 90)];

  it('has nothing to show when there are no snapshots', () => {
    expect(sampleAt([], 10)).toBeUndefined();
  });
  it('slides between the two nearest snapshots', () => {
    expect(sampleAt(list, 25)).toMatchObject({ x: 5, y: 90, pose: 'run' });
    expect(sampleAt(list, 75)).toMatchObject({ x: 15, y: 85, pose: 'jump' });
  });
  it('is exact when a snapshot has that very time', () => {
    expect(sampleAt(list, 50)).toMatchObject({ x: 10, y: 80, pose: 'jump' });
  });
  it('stays at the ends outside the recorded time', () => {
    expect(sampleAt(list, -5)).toMatchObject({ x: 0, y: 100 });
    expect(sampleAt(list, 9999)).toMatchObject({ x: 20, y: 90 });
  });
  it('waits, then jumps, instead of flying across the map after a death', () => {
    const death = [snap(0, 900, 200, { pose: 'dead' }), snap(50, 100, 700)];
    expect(sampleAt(death, 49)).toMatchObject({ x: 900, y: 200 });
    expect(sampleAt(death, 50)).toMatchObject({ x: 100, y: 700 });
  });
});

describe('Recorder', () => {
  it('keeps 20 snapshots a second, whatever the frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const r = new Recorder();
      for (let t = 0; t < 10_000; t += 1000 / fps) r.add(snap(t));
      const kept = r.finish(snap(10_000))!.snapshots.length;
      expect(kept).toBeGreaterThanOrEqual(10_000 / SNAPSHOT_EVERY_MS - 2);
      expect(kept).toBeLessThanOrEqual(10_000 / SNAPSHOT_EVERY_MS + 2);
    }
  });
  it('always keeps the exact finish', () => {
    const r = new Recorder();
    r.add(snap(0));
    expect(r.finish(snap(12.5, 77))!.snapshots.at(-1)).toMatchObject({ t: 12.5, x: 77 });
  });
  it('ignores a repeated time, so there is never a gap of zero to divide by', () => {
    const r = new Recorder();
    r.add(snap(0));
    expect(r.finish(snap(0))!.snapshots).toHaveLength(1);
  });
  it('gives up on runs over 10 minutes instead of saving half of one', () => {
    const r = new Recorder();
    for (let t = 0; t <= 11 * 60_000; t += SNAPSHOT_EVERY_MS) r.add(snap(t));
    expect(r.finish(snap(12 * 60_000))).toBeUndefined();
  });
});

describe('saving and loading', () => {
  it('gives back the same run', () => {
    const run = new Recording(POSES.map((pose, i) => snap(i * 50, i * 7, 900 - i, { pose, facing: i % 2 ? 1 : -1 })));
    expect(decode(encode(run))!.snapshots).toEqual(run.snapshots);
  });
  it('does not let rounding add up over a long run', () => {
    const run = new Recording(Array.from({ length: 2000 }, (_, i) => snap(i * 50.4)));
    expect(decode(encode(run))!.snapshots.at(-1)!.t).toBe(Math.round(1999 * 50.4));
  });
  it('keeps a 40 second run small', () => {
    const run = new Recording(Array.from({ length: 800 }, (_, i) => snap(i * 50, 1234, 2718)));
    expect(encode(run).length).toBeLessThan(20_000);
  });
  it.each([
    ['not JSON', '{oops'],
    ['null', 'null'],
    ['wrong format number', '{"format":99,"n":[0,1,2,3]}'],
    ['missing numbers', '{"format":1}'],
    ['empty', '{"format":1,"n":[]}'],
    ['cut short', '{"format":1,"n":[0,1,2]}'],
    ['text instead of a number', '{"format":1,"n":[0,"1",2,3]}'],
    ['a number too big to be real', '{"format":1,"n":[0,1e999,2,3]}'],
    ['a pose that does not exist', '{"format":1,"n":[0,1,2,99]}'],
    ['time going backwards', '{"format":1,"n":[50,1,2,3,-10,1,2,3]}'],
  ])('refuses a damaged save: %s', (_name, saved) => {
    expect(decode(saved)).toBeUndefined();
  });
});

describe('the saved best run', () => {
  const run = (ms: number) => new Recording([snap(0), snap(ms)]);
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('saves any first finish', () => {
    expect(loadBestRun()).toBeUndefined();
    offerBestRun(run(60_000));
    expect(loadBestRun()!.duration).toBe(60_000);
  });
  it('is only replaced by a faster run', () => {
    offerBestRun(run(50_000));
    offerBestRun(run(55_000));
    expect(loadBestRun()!.duration).toBe(50_000);
    offerBestRun(run(45_000));
    expect(loadBestRun()!.duration).toBe(45_000);
  });
  it('still works when storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => offerBestRun(run(1000))).not.toThrow();
    expect(loadBestRun()).toBeUndefined();
  });
});
