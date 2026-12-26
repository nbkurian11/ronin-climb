import { LEVEL_VERSION } from '../levels/level1';

/** 83456 ms -> "1:23.45" */
export function formatTime(ms: number): string {
  const totalCs = Math.floor(ms / 10); // centiseconds
  const m = Math.floor(totalCs / 6000);
  const s = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

// Best time lives in the browser's localStorage. It can be unavailable
// (private windows, blocked storage), so every access is wrapped in try/catch.
const BEST_KEY = `ronin-climb:best-ms:v${LEVEL_VERSION}`;

export function loadBest(): number | null {
  try {
    const v = localStorage.getItem(BEST_KEY);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

export function saveBest(ms: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(Math.round(ms)));
  } catch {
    /* ignore: best time just won't persist */
  }
}
