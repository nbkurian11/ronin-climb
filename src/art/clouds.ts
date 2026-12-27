import Phaser from 'phaser';
import { css } from '../config/palette';
import { glow, land, paint, ridge, rng, vertical, type Ctx } from './paint';

// Above the clouds on a pale gold morning: the sky with far peaks and clouds in one picture,
// and one bank of nearer clouds. The colours stay a little muted, so the shrine gate is the
// brightest thing up here. Sizes work the same way as FIELD's in field.ts.
export const CLOUDS = {
  back: { w: 976, h: 590, f: 0.04 },
  near: { w: 1000, h: 280, f: 0.12, solid: 110 },
};

/** A bank of puffy clouds: a row of circles, each lit from above, over a solid body. */
function bank(c: Ctx, seed: number, w: number, h: number, y: number, size: [number, number], light: string, shade: string): void {
  const r = rng(seed);
  c.fillStyle = vertical(c, y - size[1], y + size[1] * 1.6, [[0, light], [1, shade]]);
  c.beginPath();
  for (let x = -20; x < w + 40; x += size[0] * 1.15) {
    const radius = size[0] + r() * (size[1] - size[0]);
    c.moveTo(x + radius, y);
    c.arc(x, y + r() * 10, radius, 0, Math.PI * 2);
  }
  c.rect(0, y, w, h - y);
  c.fill();
}

export function createCloudsArt(scene: Phaser.Scene): void {
  const { back, near } = CLOUDS;
  paint(scene, 'clouds-back', back.w, back.h, (c) => {
    c.fillStyle = vertical(c, 0, back.h - 190, [[0, css('morning')], [1, css('morningLow')]]);
    c.fillRect(0, 0, back.w, back.h);
    glow(c, 250, back.h - 250, 260, css('sun', 0.5), css('sun', 0)); // first light
    const peaks = ridge(8, back.w, 4, 4); // mountain tops poking out of the clouds
    land(c, back.w, back.h, (x) => back.h - 225 + 70 * peaks(x), vertical(c, back.h - 300, back.h - 170, [[0, css('morningPeak')], [1, css('cloudFar')]]));
    bank(c, 41, back.w, back.h, back.h - 170, [24, 48], css('cloudFar'), css('cloudShade'));
  });
  paint(scene, 'clouds-near', near.w, near.h, (c) => bank(c, 43, near.w, near.h, 90, [30, 58], css('cloud'), css('cloudShade')));
}
