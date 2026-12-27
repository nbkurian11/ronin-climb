import Phaser from 'phaser';
import { css } from '../config/palette';
import { glow, paint, polygon, ridge, rng, vertical, type Ctx, type Pt } from './paint';

// The waterfall is a painted cliff with moving water on top. The water is two strips of
// streaks that repeat top to bottom; world/Waterfall.ts slides them down at different speeds.
export const CLIFF = { w: 340, h: 460 };
export const UPPER = { w: 66, top: 25, bottom: 214 }; // the high, narrow fall
export const LOWER = { w: 104, top: 208, bottom: 420 }; // the wide one below the ledge
const STREAK_H = 256;

function streaks(scene: Phaser.Scene, key: string, w: number, seed: number, count: number, width: [number, number], alpha: number, base: number) {
  paint(scene, key, w, STREAK_H, (c) => {
    if (base) {
      c.fillStyle = css('waterDeep', base);
      c.fillRect(0, 0, w, STREAK_H);
    }
    const r = rng(seed);
    for (let i = 0; i < count; i++) {
      const x = r() * w;
      const y = r() * STREAK_H;
      const len = 40 + r() * 130;
      const line = width[0] + r() * (width[1] - width[0]);
      const strength = alpha * (0.4 + r() * 0.6);
      for (const dy of [-STREAK_H, 0, STREAK_H]) {
        const top = y + dy;
        // Brighter at the bottom end, like water catching light as it falls
        c.strokeStyle = vertical(c, top, top + len, [[0, css('foam', 0)], [0.8, css(r() < 0.5 ? 'foam' : 'water', strength)], [1, css('foam', 0)]]);
        c.lineWidth = line;
        c.beginPath();
        c.moveTo(x, top);
        c.lineTo(x, top + len);
        c.stroke();
      }
    }
    c.globalCompositeOperation = 'destination-in'; // soften the left and right edges
    const edge = c.createLinearGradient(0, 0, w, 0);
    edge.addColorStop(0, css('white', 0));
    edge.addColorStop(0.12, css('white'));
    edge.addColorStop(0.88, css('white'));
    edge.addColorStop(1, css('white', 0));
    c.fillStyle = edge;
    c.fillRect(0, 0, w, STREAK_H);
    c.globalCompositeOperation = 'source-over';
  });
}

/** Rounded wet rocks for the water to break on. */
function boulders(c: Ctx, list: [number, number, number][]): void {
  for (const [x, y, s] of list) {
    c.beginPath();
    c.ellipse(x, y, s * 1.3, s, 0, Math.PI, 0);
    c.closePath();
    c.fillStyle = vertical(c, y - s, y, [[0, css('farPeak')], [0.3, css('cliff')], [1, css('cliffDark')]]);
    c.fill();
  }
}

export function createWaterfallArt(scene: Phaser.Scene): void {
  paint(scene, 'cliff', CLIFF.w, CLIFF.h, (c) => {
    const mid = CLIFF.w / 2;
    const rough = ridge(77, CLIFF.h, 12, 4);
    const half = (y: number) => 58 + 105 * (y / CLIFF.h) ** 0.7 + 12 * rough(y);
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (let y = 14; y <= CLIFF.h; y += 4) {
      left.unshift([mid - half(y), y]);
      right.push([mid + half(y + 170), y]);
    }
    polygon(c, [...left, [mid - 40, 6], [mid - 30, 26], [mid + 30, 26], [mid + 44, 4], ...right]);
    c.fillStyle = vertical(c, 0, CLIFF.h, [[0, css('peakLow')], [0.35, css('cliff')], [1, css('cliffDark')]]);
    c.fill();
    c.strokeStyle = css('rim', 0.5);
    c.lineWidth = 1.5;
    c.stroke();
    c.clip();
    const r = rng(5);
    for (let i = 0; i < 150; i++) {
      // Cracks and lit edges in the rock face
      const x = r() * CLIFF.w;
      const y = r() * CLIFF.h;
      const len = 10 + r() * 34;
      c.strokeStyle = r() < 0.6 ? css('cliffDark', 0.55) : css('farPeak', 0.4);
      c.lineWidth = 1 + r() * 2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + len * 0.3, y + len * 0.5);
      c.lineTo(x + len * 0.2, y + len);
      c.stroke();
    }
    for (let i = 0; i < 26; i++) {
      // Clumps of moss, away from the water
      const x = mid + (r() < 0.5 ? -1 : 1) * (62 + r() * 90);
      const y = 60 + r() * 360;
      c.fillStyle = vertical(c, y - 7, y + 6, [[0, css('hillRim', 0.8)], [1, css('hill', 0.2)]]);
      c.beginPath();
      c.ellipse(x, y, 8 + r() * 16, 5, 0, 0, Math.PI * 2);
      c.fill();
    }
    // Shadow behind the water, so it stands out
    for (const f of [UPPER, LOWER]) {
      c.filter = 'blur(6px)';
      c.fillStyle = css('cliffDark', 0.9);
      c.fillRect(mid - f.w / 2 - 6, f.top, f.w + 12, f.bottom - f.top);
      c.filter = 'none';
    }
  });

  paint(scene, 'cliff-rocks', CLIFF.w, CLIFF.h, (c) => {
    const mid = CLIFF.w / 2;
    boulders(c, [[mid - 48, 222, 15], [mid + 46, 224, 18], [mid - 14, 219, 6], [mid + 16, 220, 7]]);
    boulders(c, [[mid - 66, 432, 24], [mid + 70, 434, 28], [mid - 26, 428, 9], [mid + 24, 430, 12]]);
  });

  streaks(scene, 'water-back', LOWER.w, 91, 90, [2, 7], 0.5, 0.85);
  streaks(scene, 'water-front', LOWER.w, 92, 70, [0.8, 2.6], 0.95, 0);

  paint(scene, 'mist', 64, 64, (c) => glow(c, 32, 32, 32, css('foam', 0.5), css('foam', 0)));
  paint(scene, 'drop', 6, 6, (c) => glow(c, 3, 3, 3, css('white'), css('foam', 0)));
}
