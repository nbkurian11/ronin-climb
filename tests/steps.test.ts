import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { FrameStats } from '../src/ui/frameStats';
import { Glide, STEP_MS, Steps } from '../src/world/steps';

describe('Steps', () => {
  it.each([30, 60, 75, 144, 240])('takes 120 steps a second at %i fps', (fps) => {
    const steps = new Steps();
    let taken = 0;
    for (let i = 0; i < fps * 10; i++) taken += steps.advance(1000 / fps);
    expect(Math.abs(taken - 1200)).toBeLessThanOrEqual(1);
  });
  it('takes at least one step in every frame at 60 fps, so a key press always shows at once', () => {
    const steps = new Steps();
    for (let i = 0; i < 1000; i++) expect(steps.advance(1000 / 60 + (i % 3 - 1) * 0.4)).toBeGreaterThan(0);
  });
  it('does not rush through a long freeze', () => {
    expect(new Steps().advance(5000)).toBe(12);
  });
});

describe('Glide', () => {
  /** Something moving at 320 pixels a second, watched at a frame rate. Returns how far it moved in each frame. */
  function watch(fps: number) {
    const steps = new Steps();
    const glide = new Glide();
    const o = { x: 0, y: 0 };
    const moves: number[] = [];
    for (let i = 0; i < 300; i++) {
      const from = o.x;
      glide.restore();
      const count = steps.advance(1000 / fps);
      for (let s = 0; s < count; s++) {
        glide.mark([o]);
        o.x += (320 * STEP_MS) / 1000;
      }
      glide.show(steps.part, count > 0);
      moves.push(o.x - from);
    }
    return moves.slice(5);
  }
  it.each([50, 60, 75, 144, 165, 240])('moves the same distance in every frame at %i fps', (fps) => {
    for (const move of watch(fps)) expect(move).toBeCloseTo(320 / fps, 3);
  });
  it('does not slide across the level when he respawns', () => {
    const glide = new Glide();
    const o = { x: 900, y: 200 };
    glide.mark([o]);
    o.x += 2;
    glide.show(0.5, true);
    expect(o.x).toBe(901);
    o.x = 100; // moved by a respawn between frames
    glide.restore();
    expect(o.x).toBe(100);
    glide.mark([o]);
    glide.show(0.5, true);
    expect(o.x).toBe(100);
  });
});

it('jumps exactly as it did with 60 physics steps a second', () => {
  /** The same sums as Phaser: gravity first, then move. */
  const fly = (speed: number, step: number, seconds: number) => {
    let v = -speed;
    let y = 0;
    for (let i = 0; i < Math.round(seconds / step); i++) y += (v += TUNING.gravity * step) * step;
    return y;
  };
  for (const seconds of [0.1, 0.2, 0.35, 0.5]) expect(fly(TUNING.jumpVelocity, 1 / 120, seconds)).toBeCloseTo(fly(650, 1 / 60, seconds), 6);
});

it('FrameStats tells an even 60 fps from one with stutters', () => {
  const even = new FrameStats();
  const stutters = new FrameStats();
  for (let i = 0; i < 300; i++) {
    even.add(1000 / 60, 1);
    stutters.add(i % 100 === 50 ? 50 : 1000 / 60, 1);
  }
  expect(even.summary!.slowest).toBeCloseTo(60);
  expect(stutters.summary!.slowest).toBeCloseTo(20);
  expect(new FrameStats().summary).toBeUndefined();
});
