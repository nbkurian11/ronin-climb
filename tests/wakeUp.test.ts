import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RaceClient } from '../src/net/raceClient';

// A free server sleeps when nobody is racing. These use a pretend server and a pretend
// clock, so waiting for minutes takes no time.
const SECOND = 1000;
const NEVER = 100_000; // seconds. Not Infinity: a timer treats that as "right now"
let answersAfter = 0; // seconds until the server is awake
let whileAsleep: 'hangs' | 'refuses' = 'hangs';
let attempts = 0;
let startedAt = 0;

class PretendSocket {
  static OPEN = 1;
  readyState = 0;
  bufferedAmount = 0;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: () => void;

  constructor() {
    attempts++;
    const awakeIn = startedAt + answersAfter * SECOND - performance.now();
    if (awakeIn > 0 && whileAsleep === 'refuses') setTimeout(() => this.close(), 50);
    else setTimeout(() => this.open(), Math.max(awakeIn, 50));
  }

  private open(): void {
    if (this.readyState !== 0) return;
    this.readyState = 1;
    this.onopen?.();
  }

  send(data: string): void {
    const m = JSON.parse(data);
    if (m.type === 'ping') this.reply({ type: 'pong', t: m.t, now: performance.now() });
    if (m.type !== 'create') return;
    this.reply({ type: 'welcome', room: 'ABCD', token: 'secret' });
    this.reply({ type: 'room', room: 'ABCD', you: 0, rival: 'none', ready: [false, false], times: [null, null], startAt: null });
  }

  private reply(m: object): void {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(m) }), 10);
  }

  close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    setTimeout(() => this.onclose?.(), 0);
  }
}

let client: RaceClient;
const start = (seconds: number, asleep: typeof whileAsleep = 'hangs') => {
  answersAfter = seconds;
  whileAsleep = asleep;
  client = new RaceClient('ws://pretend');
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', PretendSocket);
  attempts = 0;
  startedAt = performance.now();
});
afterEach(() => {
  client.leave();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('never mentions waking up when the server is already awake', async () => {
  start(0);
  const seen: boolean[] = [];
  client.onChange(() => seen.push(client.waking));
  await vi.advanceTimersByTimeAsync(10 * SECOND);
  expect(client.room?.room).toBe('ABCD');
  expect(seen).not.toContain(true);
});

it.each(['hangs', 'refuses'] as const)('gets in after 75 seconds when a sleeping server %s', async (asleep) => {
  start(75, asleep);
  await vi.advanceTimersByTimeAsync(4 * SECOND);
  expect(client.waking).toBe(true);
  await vi.advanceTimersByTimeAsync(70 * SECOND);
  expect(client).toMatchObject({ waking: true, problem: undefined, room: undefined });
  await vi.advanceTimersByTimeAsync(6 * SECOND);
  expect(client).toMatchObject({ waking: false, problem: undefined, room: { room: 'ABCD' } });
});

it.each(['hangs', 'refuses'] as const)('gives up after two and a half minutes when a server %s forever', async (asleep) => {
  start(NEVER, asleep);
  await vi.advanceTimersByTimeAsync(140 * SECOND);
  expect(client.problem).toBeUndefined();
  await vi.advanceTimersByTimeAsync(11 * SECOND);
  expect(client).toMatchObject({ waking: false, problem: 'offline' });
  const before = attempts;
  await vi.advanceTimersByTimeAsync(60 * SECOND);
  expect(attempts).toBe(before); // it really stopped
});

it.each(['hangs', 'refuses'] as const)('stops trying when you go back to the menu while a server %s', async (asleep) => {
  start(NEVER, asleep);
  await vi.advanceTimersByTimeAsync(30 * SECOND);
  client.leave();
  const before = attempts;
  await vi.advanceTimersByTimeAsync(200 * SECOND);
  expect(attempts).toBe(before);
  expect(client.problem).toBeUndefined();
});
