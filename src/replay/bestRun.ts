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

/** Pass undefined to clear it, so the ghost never shows a slower run than your best time. */
export function saveBestRun(run: Recording | undefined): void {
  try {
    localStorage.removeItem(KEY);
    if (run) localStorage.setItem(KEY, encode(run));
  } catch {
    /* no ghost next time; the game still works */
  }
}
