import Phaser from 'phaser';
import { FrameStats } from './frameStats';

const REFRESH_MS = 250;

/**
 * F3 shows how smoothly the game is running. It's a plain piece of the web page, not part of
 * the game's picture, so watching the speed doesn't slow down what it measures.
 */
export function addDebugOverlay(game: Phaser.Game): void {
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);margin:0;padding:8px 10px;font:12px/1.5 ui-monospace,Consolas,monospace;color:#fff;background:rgba(0,0,0,.75);pointer-events:none';
  box.hidden = true;
  document.body.append(box);

  let stats = new FrameStats();
  let started = 0;
  let last: number | undefined;
  let refreshAt = 0;
  const begin = () => (started = performance.now());
  const end = (_renderer: unknown, time: number) => {
    const now = performance.now();
    if (last !== undefined) stats.add(time - last, now - started);
    last = time;
    if (now < refreshAt) return;
    refreshAt = now + REFRESH_MS;
    const s = stats.summary;
    if (!s) return;
    box.textContent =
      `${s.fps.toFixed(0).padStart(4)} fps    slowest 1%: ${s.slowest.toFixed(0)} fps\n` +
      `${s.gap.toFixed(1).padStart(4)} ms per frame, ${s.work.toFixed(1)} ms of it working\n` +
      `${game.canvas.width} x ${game.canvas.height} canvas`;
  };

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'F3') return;
    e.preventDefault(); // F3 is "find" in most browsers
    if (e.repeat) return;
    box.hidden = !box.hidden;
    const change = box.hidden ? 'off' : 'on';
    game.events[change](Phaser.Core.Events.PRE_STEP, begin);
    game.events[change](Phaser.Core.Events.POST_RENDER, end);
    stats = new FrameStats();
    last = undefined;
  });
}
