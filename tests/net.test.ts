import { describe, expect, it } from 'vitest';
import { LiveSource } from '../src/net/liveSource';
import { ServerClock } from '../src/net/serverClock';

describe('ServerClock', () => {
  /** A ping where the server's clock is `offset` ahead, and each direction takes its own time. */
  const ping = (c: ServerClock, at: number, offset: number, there: number, back: number) => c.learn(at, at + there + offset, at + there + back);

  it('finds the server time whatever the delay, if both directions are equal', () => {
    for (const delay of [0, 100, 250]) {
      const c = new ServerClock();
      ping(c, 1000, 50_000, delay, delay);
      expect(c.since(52_000, 2000)).toBe(0);
    }
  });
  it('trusts the quickest ping over ones that got held up', () => {
    const c = new ServerClock();
    ping(c, 0, 5000, 20, 400);
    ping(c, 1000, 5000, 20, 20);
    ping(c, 2000, 5000, 300, 20);
    expect(c.since(8000, 3000)).toBe(0);
  });
  it('never makes the timer jump during a race', () => {
    const c = new ServerClock();
    ping(c, 0, 5000, 20, 60);
    const before = c.since(6000, 2000);
    ping(c, 2000, 5000, 1, 1); // a better measurement arrives mid race
    expect(c.since(6000, 3000) - before).toBe(1000);
  });
});

describe('LiveSource', () => {
  /**
   * Play 10 seconds of someone running at a steady 320 pixels a second through a pretend
   * connection, and measure how even the movement looks on screen at 60 fps.
   */
  function watch(delay: number, wobble: number) {
    const live = new LiveSource();
    const arriving: { at: number; t: number }[] = [];
    let last = 0;
    for (let t = 0, i = 0; t < 10_000; t += 50, i++) {
      last = Math.max(last, t + delay + ((i * 37) % 100) / 100 * wobble); // messages never overtake each other
      arriving.push({ at: last, t });
    }
    const steps: number[] = [];
    let previous: number | undefined;
    for (let now = 0; now < 10_000; now += 1000 / 60) {
      while (arriving[0]?.at <= now) {
        const { t } = arriving.shift()!;
        live.add({ t, x: t * 0.32, y: 0, facing: 1, pose: 'run' }, now);
      }
      const x = live.at(now)?.x;
      if (x !== undefined && previous !== undefined && now > 3000) steps.push(x - previous);
      previous = x;
    }
    return { stalls: steps.filter((s) => s < 0.5).length, smallest: Math.min(...steps), biggest: Math.max(...steps), delay: live.shownDelay };
  }

  it.each([[0, 0], [100, 0], [250, 0], [100, 40], [250, 80]])('is smooth with %i ms delay and up to %i ms of wobble', (delay, wobble) => {
    const seen = watch(delay, wobble);
    const perfect = 320 / 60;
    expect(seen.stalls).toBe(0);
    expect(seen.smallest).toBeGreaterThan(perfect * 0.85);
    expect(seen.biggest).toBeLessThan(perfect * 1.15);
    expect(seen.delay).toBeLessThan(delay + wobble + 90);
  });
  it('shows nothing until something arrives', () => {
    expect(new LiveSource().at(100)).toBeUndefined();
  });
  it('waits in place if the other player goes silent', () => {
    const live = new LiveSource();
    live.add({ t: 0, x: 5, y: 5, facing: 1, pose: 'run' }, 30);
    expect(live.at(20_000)).toMatchObject({ x: 5, y: 5 });
  });
});
