import Phaser from 'phaser';
import { css } from '../config/palette';
import { RES, VIEW } from '../config/view';
import { glow, land, paint, polygon, ridge, rng, vertical, type Ctx, type Pt } from './paint';

// The field on a golden afternoon. To be quick to draw, everything that moves together is one
// picture: the sky, sun, far mountains and cliff are all 'field-back'. Only two pictures of
// hills go in front of it, and each is no taller than it needs to be.

/**
 * Each picture's size, and `f`, its parallax: 0 = glued to the screen, 1 = moves with the level.
 * From `solid` pixels below its top, a picture completely covers whatever is behind it.
 */
export const FIELD = {
  back: { w: 982, h: 610, f: 0.06 },
  mid: { w: 1002, h: 250, f: 0.12, solid: 95 },
  near: { w: 1034, h: 150, f: 0.22, solid: 48 },
};

/** Middle of the waterfall, and its two falls. y is measured up from the bottom of 'field-back'. */
export const FALLS = { x: 176, upper: { w: 50, top: 458, bottom: 262 }, lower: { w: 80, top: 268, bottom: 70 } };
export const STREAK_H = 256;

function cliff(c: Ctx, bottom: number): void {
  const { x, upper, lower } = FALLS;
  const height = 462;
  const top = bottom - height;
  const rough = ridge(77, height, 9, 3);
  const half = (d: number) => 50 + 92 * (d / height) ** 0.7 + 10 * rough(d);
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let d = 16; d <= height; d += 4) {
    left.unshift([x - half(d), top + d]);
    right.push([x + half(d + 170), top + d]);
  }
  polygon(c, [...left, [x - 34, top + 8], [x - 25, top + 30], [x + 25, top + 30], [x + 38, top + 6], ...right]);
  c.fillStyle = vertical(c, top, bottom, [[0, css('cliff')], [0.55, css('cliffLow')], [1, css('midHill')]]);
  c.fill();
  // A soft hollow in the rock behind the water
  c.save();
  c.clip();
  c.filter = 'blur(7px)';
  c.fillStyle = css('midHill', 0.55);
  for (const f of [upper, lower]) c.fillRect(x - f.w / 2 - 4, bottom - f.top, f.w + 8, f.top - f.bottom);
  c.restore();
}

export function createFieldArt(scene: Phaser.Scene): void {
  const { back, mid, near } = FIELD;
  const picture = (key: string) => scene.textures.get(key).getSourceImage() as HTMLCanvasElement;

  // The water: broad, pale streaks that repeat top to bottom
  paint(scene, 'water', FALLS.lower.w, STREAK_H, (c) => {
    const w = FALLS.lower.w;
    c.fillStyle = css('waterDeep');
    c.fillRect(0, 0, w, STREAK_H);
    const r = rng(91);
    for (let i = 0; i < 34; i++) {
      const [x, y, len] = [r() * w, r() * STREAK_H, 70 + r() * 120];
      const color = r() < 0.45 ? 'foam' : 'water';
      c.lineWidth = 2 + r() * 4;
      for (const dy of [-STREAK_H, 0, STREAK_H]) {
        c.strokeStyle = vertical(c, y + dy, y + dy + len, [[0, css(color, 0)], [0.6, css(color, 0.6)], [1, css(color, 0)]]);
        c.beginPath();
        c.moveTo(x, y + dy);
        c.lineTo(x, y + dy + len);
        c.stroke();
      }
    }
    c.globalCompositeOperation = 'destination-in'; // soften the left and right edges
    const edge = c.createLinearGradient(0, 0, w, 0);
    for (const [at, a] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]) edge.addColorStop(at, css('white', a));
    c.fillStyle = edge;
    c.fillRect(0, 0, w, STREAK_H);
  });

  // Mist where each fall lands. It doesn't move, so it never catches the eye.
  paint(scene, 'mist', 150, 50, (c) => {
    c.save();
    c.scale(1, 1 / 3);
    glow(c, 75, 75, 75, css('foam', 0.55), css('foam', 0));
    c.restore();
    c.filter = 'blur(5px)'; // a band of foam, which hides the edge where the wider fall starts
    c.fillStyle = css('foam', 0.6);
    c.beginPath();
    c.ellipse(75, 24, 36, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.filter = 'none';
  });

  paint(scene, 'field-back', back.w, back.h, (c) => {
    c.fillStyle = vertical(c, back.h - VIEW.h, back.h - 90, [[0, css('sky')], [1, css('skyLow')]]);
    c.fillRect(0, 0, back.w, back.h);
    // The sun: a pale disc with a wide, faint glow
    const [sx, sy] = [762, back.h - VIEW.h + 112];
    glow(c, sx, sy, 190, css('sun', 0.75), css('sun', 0));
    c.fillStyle = css('sun');
    c.beginPath();
    c.arc(sx, sy, 38, 0, Math.PI * 2);
    c.fill();
    const peaks = ridge(3, back.w, 5, 4);
    land(c, back.w, back.h, (x) => back.h - 265 + 62 * peaks(x), vertical(c, back.h - 330, back.h - 120, [[0, css('farPeak')], [1, css('farPeakLow')]]));
    cliff(c, back.h - 28);
    // Still water, for when the camera is so high that the moving water is switched off
    for (const { w, top, bottom } of [FALLS.upper, FALLS.lower]) {
      const [x, h] = [FALLS.x - w / 2, top - bottom];
      c.drawImage(picture('water'), 0, 0, picture('water').width, h * RES, x, back.h - top, w, h);
      c.drawImage(picture('mist'), FALLS.x - 75, back.h - bottom - 25, 150, 50);
    }
  });

  // Middle hills: hazy, with a few round tree tops along the skyline
  paint(scene, 'field-mid', mid.w, mid.h, (c) => {
    const curve = ridge(21, mid.w, 4, 2, true);
    const top = (x: number) => 62 + 30 * curve(x);
    const r = rng(11);
    c.fillStyle = css('midHill');
    for (let i = 0; i < 9; i++) {
      const x = r() * mid.w;
      const size = 9 + r() * 9;
      for (const [dx, dy] of [[-0.8, 0], [0.8, 0], [0, -0.6]]) {
        c.beginPath();
        c.arc(x + dx * size, top(x) + dy * size, size, 0, Math.PI * 2);
        c.fill();
      }
    }
    land(c, mid.w, mid.h, top, vertical(c, 30, 190, [[0, css('midHill')], [1, css('midHillLow')]]));
  });

  // Near hill, dark teal, with tall dry grass standing in front of it
  paint(scene, 'field-near', near.w, near.h, (c) => {
    const curve = ridge(33, near.w, 4, 2, true);
    land(c, near.w, near.h, (x) => 30 + 16 * curve(x), vertical(c, 20, 120, [[0, css('nearHill')], [1, css('nearHillDark')]]));
    const r = rng(23);
    for (let i = 0; i < 230; i++) {
      const x = r() * near.w;
      const h = 24 + r() * 44;
      const lean = 3 + r() * 12; // all one way, as if in a light wind
      const tip: Pt = [x + lean, 122 - h];
      c.strokeStyle = vertical(c, tip[1], 122, [[0, css('dryGrass', 0.7)], [1, css('nearHill', 0.2)]]);
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(x, 122);
      c.quadraticCurveTo(x, 122 - h * 0.6, ...tip);
      c.stroke();
      if (h < 50 || r() < 0.4) continue;
      c.save(); // a slim, feathery seed head that carries on the line of the stalk
      c.translate(...tip);
      c.rotate(0.45 + lean * 0.03);
      c.fillStyle = css('dryPlume', 0.5);
      c.beginPath();
      c.ellipse(0, -6, 1.7, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  });
}
