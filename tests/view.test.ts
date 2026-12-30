import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
const { fitPicture } = await import('../src/config/view');
const { SpeedGuard } = await import('../src/config/speedGuard');

describe('fitPicture', () => {
  it('uses one canvas pixel for each screen pixel, so nothing gets stretched', () => {
    for (const [w, h, ratio] of [[1280, 720, 1.5], [1000, 600, 1], [1720, 900, 1.5], [1536, 730, 1.25], [820, 1180, 2], [1366, 768, 1.1]]) {
      const p = fitPicture(w, h, ratio, 3840);
      expect([p.canvasW, p.canvasH]).toEqual([p.w, p.h]);
      for (const n of [p.w, p.h, p.left, p.top]) expect(Number.isInteger(n)).toBe(true);
    }
  });
  it('fills the window in one direction and never sticks out', () => {
    for (let w = 300; w < 2600; w += 37)
      for (const h of [400, 777, 1080]) {
        const p = fitPicture(w, h, 1, 3840);
        expect(p.w).toBeLessThanOrEqual(w);
        expect(p.h).toBeLessThanOrEqual(h);
        expect(w - p.w < 2 || h - p.h < 2).toBe(true);
        expect(p.w / p.h).toBeCloseTo(16 / 9, 1);
      }
  });
  it('stops at the limit, but still fills a bigger screen', () => {
    expect(fitPicture(2560, 1440, 3, 3840)).toMatchObject({ canvasW: 3840, canvasH: 2160, w: 7680, h: 4320, scale: 4 });
  });
  it('survives a window with no size', () => {
    expect(fitPicture(0, 0, 1, 3840).canvasW).toBe(1);
  });
});

describe('SpeedGuard', () => {
  /** Play for a while where one in every `n` frames is missed. Returns the canvas width it ends on. */
  function play(width: number, n: number, frames = 5000) {
    const guard = new SpeedGuard();
    let canvas = Math.min(width, guard.maxWidth);
    for (let i = 1; i <= frames; i++) if (guard.add(i % n === 0 ? 33.3 : 16.7, canvas)) canvas = Math.min(width, guard.maxWidth);
    return canvas;
  }
  it('leaves a smooth game alone', () => {
    expect(play(3840, Infinity)).toBe(3840);
    expect(play(3840, 100)).toBe(3840);
  });
  it('makes a struggling 4K canvas smaller, but never below 1920', () => {
    expect(play(3840, 10, 240)).toBe(2560);
    expect(play(3840, 10)).toBe(1920);
  });
  it('does nothing on ordinary screens, where a smaller canvas would only blur', () => {
    expect(play(1688, 3)).toBe(1688);
    expect(play(1920, 3)).toBe(1920);
  });
  it('forgives one bad moment', () => {
    const guard = new SpeedGuard();
    for (let i = 0; i < 1200; i++) expect(guard.add(i < 100 ? 40 : 16.7, 3840)).toBe(false);
  });
});
