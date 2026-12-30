import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Track } from '../server/moves';
import { unpack, type PackedSnapshot } from '../shared/protocol';
import { LEVEL_1, TILE } from '../src/levels/level1';

// The races in tests/races were played by robots in real browsers, through the real server.
// Record them again with `node scripts/recordRaces.ts` when the level or the movement changes.
interface Race {
  positions: PackedSnapshot[];
  finish: PackedSnapshot;
}
const FOLDER = new URL('./races/', import.meta.url);
const RACES = readdirSync(FOLDER).map((file) => [file.replace('.json', '').replaceAll('-', ' '), JSON.parse(readFileSync(new URL(file, FOLDER), 'utf8')) as Race] as const);

const [FALL, RUN, DEAD] = [7, 3, 13]; // pose and direction packed together

/** Send a whole race. `lag` is how late each message arrives. */
function judge({ positions, finish }: Race, lag = 0) {
  const track = new Track();
  const refused = positions.filter((s) => !track.move(unpack(s), s[0] + lag));
  return { refused: refused.length, firstRefused: refused[0]?.[0], finished: track.finish(unpack(finish), finish[0] + lag) };
}
/** The same race, played too fast. */
const atSpeed = ({ positions, finish }: Race, k: number): Race => {
  const faster = ([t, ...rest]: PackedSnapshot): PackedSnapshot => [Math.round(t / k), ...rest];
  return { positions: positions.map(faster), finish: faster(finish) };
};

/** Positions sent every 50 ms, moving steadily from the start. Returns how many were refused. */
function send(track: Track, from: number, to: number, at: (ms: number) => [x: number, y: number], look = RUN) {
  let refused = 0;
  for (let t = from; t <= to; t += 50) if (!track.move(unpack([t, ...(at(t - from).map(Math.round) as [number, number]), look]), t)) refused++;
  return refused;
}
const lantern = (row: number): [number, number] => [(LEVEL_1[row].indexOf('C') + 0.5) * TILE, (row + 1) * TILE - 20];
const [START_X, START_Y] = [80, 2764];

describe('real races', () => {
  it.each(RACES)('accepts every position and the finish: %s', (_name, race) => {
    for (const lag of [0, 30, 700]) expect(judge(race, lag)).toEqual({ refused: 0, firstRefused: undefined, finished: true });
  });
  it.each(RACES)('still accepts it when half of the messages never arrive: %s', (_name, race) => {
    const some = race.positions.filter(([, , , look], i) => i % 2 === 0 || look >> 1 === 6);
    expect(judge({ ...race, positions: some })).toMatchObject({ refused: 0, finished: true });
  });
  it.each(RACES)('refuses it at 1.3x speed, within seconds, and never gives it a time: %s', (_name, race) => {
    const verdict = judge(atSpeed(race, 1.3));
    expect(verdict.finished).toBe(false);
    expect(verdict.firstRefused).toBeLessThan(3000);
  });
});

describe('cheaters', () => {
  it('cannot run at 1.3x speed for a fifth of a second', () => {
    const track = new Track();
    expect(send(track, 50, 250, (ms) => [START_X + 50 + ms * 0.32 * 1.3, START_Y])).toBeGreaterThan(0);
  });
  it('gain next to nothing by taking the allowance with every message', () => {
    const track = new Track();
    let x = START_X;
    for (let t = 50; t <= 10_000; t += 50) for (let step = 26; step >= 0; step--) if (track.move(unpack([t, x + step, START_Y, RUN]), t)) {
      x += step;
      break;
    }
    expect((x - START_X) / 10_000 / 0.32).toBeLessThan(1.05); // it was 3.5 times with the old check
  });
  it('cannot get a finish by behaving at the end', () => {
    const track = new Track();
    send(track, 50, 3000, (ms) => [START_X + ((ms * 0.6) % 800), START_Y]);
    const last = track.last!;
    // Now climb slowly and honestly, all the way to the gate.
    const [t0, t1] = [last.t + 50, 40_000];
    for (let t = t0; t < t1; t += 50) {
      const k = (t - t0) / (t1 - t0);
      track.move({ ...last, t, x: last.x + (1072 - last.x) * k, y: last.y + (204 - last.y) * k }, t);
    }
    expect(track.last!.y).toBeLessThan(220);
    expect(track.finish(unpack([t1, 1072, 204, 1]), t1)).toBe(false);
  });
  it('cannot use a fake death to appear at a lantern they have not reached', () => {
    const track = new Track();
    track.move(unpack([50, START_X, START_Y, DEAD]), 50);
    for (const row of [75, 55, 37, 14]) expect(track.move(unpack([400, ...lantern(row), 1]), 400)).toBe(false);
  });
});

describe('honest things that look odd', () => {
  it('accepts falling at top speed while running at top speed', () => {
    const track = new Track();
    track.move(unpack([20_000, 300, 1000, FALL]), 20_000);
    expect(send(track, 20_050, 21_500, (ms) => [316 + ms * 0.32, 1045 + ms * 0.9], FALL)).toBe(0);
  });
  it('accepts coming back at a lantern, even if the connection was down during the death', () => {
    for (const sawDeath of [true, false]) {
      const track = new Track();
      track.move(unpack([15_000, 1140, 1700, RUN]), 15_000); // above and far to the side of the lantern
      if (sawDeath) track.move(unpack([15_050, 1140, 1700, DEAD]), 15_050);
      const [x, y] = lantern(75);
      const back = 15_000 + (sawDeath ? 500 : 1500);
      expect(track.move(unpack([back, x + 100, y, RUN]), back)).toBe(true);
    }
  });
  it('accepts a page refreshed in the middle of a race', () => {
    const track = new Track();
    track.move(unpack([15_000, 900, 1700, RUN]), 15_000);
    expect(send(track, 18_000, 20_000, (ms) => [START_X + ms * 0.32, START_Y])).toBe(0);
  });
  it.each([16, 34, 50])('accepts jumping into the gate %i ms after the last position', (ms) => {
    const track = new Track();
    track.move(unpack([27_000 - ms, 1040, 112, FALL]), 27_000);
    expect(track.finish(unpack([27_000, 1046, 204, 1]), 27_000)).toBe(true);
  });
});
