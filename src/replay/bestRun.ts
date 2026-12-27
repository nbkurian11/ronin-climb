import { LEVEL_VERSION } from '../levels/level1';
import { decode, encode, type Recording } from './recording';

// Your best run, kept in this browser. Like best times, it belongs to one level version.
// Storage can be blocked or full, so every access is wrapped in try/catch.
const KEY = `ronin-climb:best-run:v${LEVEL_VERSION}`;

export function loadBestRun(): Recording | undefined {
  try {
    const saved = localStorage.getItem(KEY);
    return saved ? decode(saved) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Keep this run if it's the fastest one recorded. It's compared with the saved RUN, not the
 * best TIME: someone can have a best time from before ghosts existed, and they should still
 * get a ghost from their next finish.
 */
export function offerBestRun(run: Recording): void {
  const saved = loadBestRun();
  if (saved && saved.duration <= run.duration) return;
  try {
    localStorage.setItem(KEY, encode(run));
  } catch {
    /* no ghost next time; the game still works */
  }
}
