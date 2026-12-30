import { describe, expect, it, vi } from 'vitest';
import { Recorder } from '../src/replay/recording';
import { RunClock } from '../src/util/runClock';

// Runs GameScene's own update() with slow and uneven frames, and compares its timer with the
// real clock. Only the parts that need a browser are stand-ins.
vi.mock('phaser', () => {
  class Scene {}
  class Thing {}
  return { default: { Scene, Input: { Keyboard: { KeyCodes: {}, JustDown: () => false } }, GameObjects: { Sprite: Thing, Text: Thing }, Physics: { Arcade: { Sprite: Thing } } } };
});
const { GameScene } = await import('../src/scenes/GameScene');

const FPS_60 = [1000 / 60];
const SLOW: [string, number[]][] = [
  ['60 fps', FPS_60],
  ['20 fps', [50]],
  ['uneven frames', [16, 17, 45, 16, 90, 33]],
  ['a 300 ms freeze every second', [...Array(42).fill(1000 / 60), 300]],
];

function play() {
  const scene: any = Object.create(GameScene.prototype);
  const shown: number[] = [];
  let moved = 0;
  Object.assign(scene, {
    clock: new RunClock(),
    elapsedMs: 0,
    won: false,
    background: { update() {} },
    hud: { update() {} },
    player: { y: 0 },
    other: { show: (t: number) => shown.push(t) },
    move: (ms: number) => (moved += ms),
  });
  let now = 123_456.7; // the page has been open for a while
  scene.update(now, 16); // the first frame starts the clock
  return {
    scene,
    get now() {
      return now;
    },
    get moved() {
      return moved;
    },
    get ghost() {
      return shown.at(-1)!;
    },
    /** Phaser's own idea of the frame's length is wrong on purpose: the timer mustn't use it. */
    frame(ms: number) {
      now += ms;
      scene.update(now, 16.67);
    },
    wait: (ms: number) => void (now += ms),
  };
}

describe('the single player timer', () => {
  it.each(SLOW)('matches the real clock with %s', (_name, frames) => {
    const g = play();
    const start = g.now;
    for (let i = 0; g.now - start < 40_000; i++) g.frame(frames[i % frames.length]);
    expect(g.scene.elapsedMs).toBeCloseTo(g.now - start, 6);
  });
  it.each(SLOW)('keeps the ghost and the movement on the same clock with %s', (_name, frames) => {
    const g = play();
    for (let i = 0; i < 500; i++) {
      g.frame(frames[i % frames.length]);
      expect(g.ghost).toBe(g.scene.elapsedMs);
    }
    expect(g.moved).toBeCloseTo(g.scene.elapsedMs, 6);
  });
  it('leaves out time spent paused, every time', () => {
    const g = play();
    for (let pause = 0; pause < 5; pause++) {
      for (let i = 0; i < 100; i++) g.frame(20);
      g.scene.clock.stop();
      g.wait(60_000);
      g.frame(20); // the first frame back
    }
    expect(g.scene.elapsedMs).toBeCloseTo(5 * 100 * 20, 6);
    expect(g.moved).toBeCloseTo(g.scene.elapsedMs, 6); // pausing can't be used to move for free
    expect(g.ghost).toBe(g.scene.elapsedMs);
  });
  it('stops your time at the gate, but lets the ghost carry on', () => {
    const g = play();
    for (let i = 0; i < 100; i++) g.frame(20);
    g.scene.won = true;
    for (let i = 0; i < 50; i++) g.frame(20);
    expect(g.scene.elapsedMs).toBeCloseTo(2000, 6);
    expect(g.ghost).toBeCloseTo(3000, 6);
  });
  it('plays back a slow run in time with the run it came from', () => {
    const slow = play();
    const recorder = new Recorder();
    const at = (t: number) => ({ t, x: t * 0.32, y: 0, facing: 1 as const, pose: 'run' as const });
    for (let i = 0; i < 400; i++) {
      slow.frame([16, 17, 45, 16, 90, 33][i % 6]);
      recorder.add(at(slow.scene.elapsedMs));
    }
    const ghost = recorder.finish(at(slow.scene.elapsedMs + 1))!;
    const fast = play();
    while (fast.scene.elapsedMs < 14_000) {
      fast.frame(1000 / 60);
      expect(ghost.at(fast.ghost)!.x).toBeCloseTo(fast.scene.elapsedMs * 0.32, 0);
    }
  });
});
