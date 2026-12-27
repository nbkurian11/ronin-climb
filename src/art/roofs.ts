import Phaser from 'phaser';
import { css, type ColorName } from '../config/palette';
import { glow, land, paint, ridge, rng, vertical, type Ctx } from './paint';

// The rooftops at late sunset: one picture of the sky, sun and hazy far city, and one of the
// nearer roofs in front. Sizes work the same way as FIELD's in field.ts.
export const ROOFS = {
  back: { w: 980, h: 610, f: 0.05 },
  near: { w: 1012, h: 340, f: 0.16, solid: 200 },
};

/** Two colours for one row of buildings: the light one is for the tops of the roofs. */
type Shades = { dark: ColorName; light: ColorName; lit: boolean };

/** A row of pagodas and houses standing on `ground`. */
function city(c: Ctx, seed: number, ground: number, size: number, shades: Shades, houses: [number, number][], pagodas: [number, number, number][]): void {
  const r = rng(seed);
  const wall = (x: number, w: number, y: number, h: number) => {
    c.fillStyle = css(shades.dark);
    c.fillRect(x - w / 2, y, w, h + 1);
    if (!shades.lit) return;
    for (let wx = x - w / 2 + 9; wx <= x + w / 2 - 13; wx += 14) {
      if (r() > 0.38) continue;
      glow(c, wx + 2.5, y + h / 2 + 1, 13, css('window', 0.3), css('window', 0));
      c.fillStyle = css('window', 0.9);
      c.fillRect(wx, y + h / 2 - 3, 5, 8);
    }
  };
  /** A curved roof with upturned corners. */
  const roof = (x: number, w: number, y: number, h: number) => {
    c.beginPath();
    c.moveTo(x - w / 2 - 3, y - 5);
    c.quadraticCurveTo(x - w / 4, y - 2, x - w * 0.2, y - h);
    c.lineTo(x + w * 0.2, y - h);
    c.quadraticCurveTo(x + w / 4, y - 2, x + w / 2 + 3, y - 5);
    c.quadraticCurveTo(x + w / 2, y + 1, x + w / 2 - 6, y + 1);
    c.lineTo(x - w / 2 + 6, y + 1);
    c.quadraticCurveTo(x - w / 2, y + 1, x - w / 2 - 3, y - 5);
    c.closePath();
    c.fillStyle = vertical(c, y - h, y, [[0, css(shades.light)], [1, css(shades.dark)]]);
    c.fill();
  };
  for (const [x, w] of houses) {
    wall(x, w * size, ground - 24 * size, 24 * size);
    roof(x, (w + 26) * size, ground - 23 * size, 20 * size);
  }
  for (const [x, tiers, w] of pagodas) {
    const step = 32 * size;
    c.fillStyle = css(shades.light);
    c.fillRect(x - 1, ground - tiers * step - 24 * size, 2, 28 * size); // spire
    for (let i = 0; i < tiers; i++) {
      const width = w * size * (1 - 0.13 * i);
      const y = ground - i * step;
      wall(x, width, y - 22 * size, 22 * size);
      roof(x, width + 34 * size, y - 21 * size, 13 * size);
    }
  }
}

export function createRoofsArt(scene: Phaser.Scene): void {
  const { back, near } = ROOFS;
  paint(scene, 'roofs-back', back.w, back.h, (c) => {
    c.fillStyle = vertical(c, 0, back.h - 170, [[0, css('dusk')], [0.55, css('duskMid')], [1, css('duskLow')]]);
    c.fillRect(0, 0, back.w, back.h);
    const [sx, sy] = [762, back.h - 285]; // right below the field's sun, so it looks like one sun sinking
    glow(c, sx, sy, 230, css('duskSun', 0.6), css('duskSun', 0));
    c.fillStyle = css('duskSun');
    c.beginPath();
    c.arc(sx, sy, 44, 0, Math.PI * 2);
    c.fill();
    const peaks = ridge(12, back.w, 5, 4);
    land(c, back.w, back.h, (x) => back.h - 262 + 48 * peaks(x), vertical(c, back.h - 320, back.h - 130, [[0, css('duskPeak')], [1, css('duskLow')]]));
    const ground = back.h - 180;
    city(c, 5, ground, 0.62, { dark: 'farRoof', light: 'farRoof', lit: false },
      [[60, 60], [210, 50], [330, 64], [500, 52], [560, 44], [760, 60], [930, 50]], [[140, 4, 70], [430, 3, 60], [660, 5, 76], [850, 3, 60]]);
    c.fillStyle = vertical(c, ground, back.h - 60, [[0, css('farRoof')], [1, css('farRoofLow')]]);
    c.fillRect(0, ground, back.w, back.h);
  });

  // The near roofs fade into evening haze lower down, so the dark ronin never stands on dark.
  paint(scene, 'roofs-near', near.w, near.h, (c) => {
    const ground = near.solid - 2;
    city(c, 67, ground, 1, { dark: 'nearRoof', light: 'nearRoofLight', lit: true },
      [[205, 56], [290, 40], [525, 62], [590, 40], [800, 48], [985, 50]], [[96, 4, 82], [410, 3, 62], [680, 4, 74], [900, 2, 56]]);
    c.fillStyle = vertical(c, ground, near.h - 20, [[0, css('nearRoof')], [1, css('roofHaze')]]);
    c.fillRect(0, ground, near.w, near.h);
  });
}
