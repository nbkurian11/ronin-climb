import { describe, expect, it } from 'vitest';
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
