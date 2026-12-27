import Phaser from 'phaser';
import { css, type ColorName } from '../config/palette';
import { VIEW } from '../config/view';
import { glow, paint, polygon, ridge, rng, vertical, wrapped, type Ctx, type Pt } from './paint';

// Background strips. Each is one screen wide and tiles seamlessly left-right.
// These are the rooftops and the clouds, still in their old colours. The field is in field.ts.
const W = VIEW.w;

/** Heights of the strips, shared with world/Background.ts. */
export const STRIP_H = { far: 330, mountains: 340, pagodas: 270, cloudband: 120, cloudsea: 220, wisps: 90 };

const SKIES: Record<string, [number, ColorName][]> = {
  'bg-sky-roofs': [[0, 'violetTop'], [0.5, 'violetMid'], [1, 'violetLow']],
  'bg-sky-sky': [[0, 'dawnTop'], [0.38, 'dawnMid'], [0.68, 'dawnLow'], [0.9, 'dawnGlow']],
};

/** Fill everything below an outline, then draw a soft line of light along its top. */
function land(c: Ctx, h: number, top: (x: number) => number, fill: CanvasGradient, rim: string, rimWidth = 1.5): void {
  const line: Pt[] = [];
  for (let x = -4; x <= W + 4; x += 2) line.push([x, top(x)]);
  polygon(c, [...line, [W + 4, h], [-4, h]]);
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = rim;
  c.lineWidth = rimWidth;
  c.beginPath();
  line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}

/** Puffy clouds: circles in the rim colour, then the same circles nudged down in the body colour. */
function puffs(c: Ctx, seed: number, gap: number, y: number, size: [number, number], body: string | CanvasGradient, rim: string): void {
  const r = rng(seed);
  const circles: [number, number, number][] = [];
  for (let x = 0; x < W; x += gap) circles.push([x + r() * gap * 0.6, y + r() * 12, size[0] + r() * (size[1] - size[0])]);
  for (const [color, nudge] of [[rim, 0], [body, 3]] as const) {
    c.fillStyle = color;
    wrapped(c, W, () => {
      for (const [x, cy, radius] of circles) {
        c.beginPath();
        c.arc(x, cy + nudge, radius, 0, Math.PI * 2);
        c.fill();
      }
    });
  }
}

export function createBackgroundArt(scene: Phaser.Scene): void {
  /** A repeating strip. Its last row is left clear, or it would bleed into the top edge as a thin line. */
  const strip = (key: string, h: number, draw: (c: Ctx) => void) =>
    paint(scene, key, W, h, (c) => {
      draw(c);
      c.clearRect(0, h - 1, W, 1);
    });

  for (const [key, stops] of Object.entries(SKIES))
    paint(scene, key, W, VIEW.h, (c) => {
      c.fillStyle = vertical(c, 0, VIEW.h, stops.map(([at, name]) => [at, css(name)]));
      c.fillRect(0, 0, W, VIEW.h);
    });

  paint(scene, 'bg-stars', W, VIEW.h, (c) => {
    const r = rng(7);
    for (let i = 0; i < 170; i++) {
      const x = r() * W;
      const y = r() * 440;
      const size = 0.4 + r() * r() * 1.3;
      if (size > 1.2) glow(c, x, y, 7, css('white', 0.35), css('white', 0));
      c.fillStyle = css('white', 0.35 + r() * 0.6);
      c.beginPath();
      c.arc(x, y, size, 0, Math.PI * 2);
      c.fill();
    }
  });

  paint(scene, 'bg-moon', 260, 260, (c) => {
    glow(c, 130, 130, 130, css('moon', 0.28), css('moon', 0));
    c.beginPath();
    c.arc(130, 130, 35, 0, Math.PI * 2);
    const g = c.createRadialGradient(120, 118, 5, 130, 130, 36);
    g.addColorStop(0, css('white'));
    g.addColorStop(1, css('moon'));
    c.fillStyle = g;
    c.fill();
    c.fillStyle = css('stoneLight', 0.3);
    for (const [x, y, s] of [[118, 122, 7], [142, 132, 9], [126, 148, 5], [140, 112, 4]]) {
      c.beginPath();
      c.arc(x, y, s, 0, Math.PI * 2);
      c.fill();
    }
  });

  // Two mountain ranges. The further one is paler, as if seen through haze.
  strip('bg-far', STRIP_H.far, (c) => {
    const top = ridge(3, W, 7, 5);
    const fill = vertical(c, 30, 220, [[0, css('farRange')], [1, css('farRangeLow')]]);
    land(c, STRIP_H.far, (x) => 95 + 75 * top(x), fill, css('rangeRim', 0.5));
  });
  strip('bg-mountains', STRIP_H.mountains, (c) => {
    const top = ridge(12, W, 6, 6);
    const fill = vertical(c, 40, 260, [[0, css('range')], [1, css('rangeLow')]]);
    land(c, STRIP_H.mountains, (x) => 130 + 85 * top(x), fill, css('rangeRim', 0.55));
  });

  // ROOFTOPS: pagodas and houses, some with a light on.
  strip('bg-pagodas', STRIP_H.pagodas, (c) => {
    const ground = 246;
    const r = rng(67);
    const wall = (cx: number, w: number, y: number, h: number) => {
      c.fillStyle = vertical(c, y, y + h, [[0, css('towerDark')], [1, css('tower')]]);
      c.fillRect(cx - w / 2, y, w, h);
      for (let x = cx - w / 2 + 8; x <= cx + w / 2 - 12; x += 13) {
        if (r() > 0.5) continue;
        glow(c, x + 2.5, y + h / 2 + 1, 15, css('window', 0.35), css('window', 0));
        c.fillStyle = css('window');
        c.fillRect(x, y + h / 2 - 3, 5, 8);
      }
    };
    /** A curved roof with upturned corners. */
    const roof = (cx: number, w: number, y: number, h: number) => {
      c.beginPath();
      c.moveTo(cx - w / 2 - 3, y - 5);
      c.quadraticCurveTo(cx - w / 4, y - 2, cx - w * 0.2, y - h);
      c.lineTo(cx + w * 0.2, y - h);
      c.quadraticCurveTo(cx + w / 4, y - 2, cx + w / 2 + 3, y - 5);
      c.quadraticCurveTo(cx + w / 2, y + 1, cx + w / 2 - 6, y + 1);
      c.lineTo(cx - w / 2 + 6, y + 1);
      c.quadraticCurveTo(cx - w / 2, y + 1, cx - w / 2 - 3, y - 5);
      c.closePath();
      c.fillStyle = vertical(c, y - h, y, [[0, css('towerRim')], [1, css('tower')]]);
      c.fill();
    };
    const pagoda = (cx: number, tiers: number, baseW: number) => {
      let y = ground;
      c.strokeStyle = css('towerRim');
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx, y - tiers * 32);
      c.lineTo(cx, y - tiers * 32 - 30);
      c.stroke();
      for (let i = 0; i < tiers; i++) {
        const w = baseW * (1 - 0.13 * i);
        wall(cx, w, y - 22, 22);
        roof(cx, w + 34, y - 21, 13);
        y -= 32;
      }
    };
    const house = (cx: number, w: number) => {
      wall(cx, w, ground - 24, 24);
      roof(cx, w + 26, ground - 23, 20);
    };
    c.fillStyle = css('towerDark');
    c.fillRect(0, ground - 1, W, 40);
    for (const [cx, w] of [[205, 56], [285, 40], [520, 62], [585, 40], [790, 48]]) house(cx, w);
    for (const [cx, tiers, w] of [[100, 5, 82], [410, 3, 62], [665, 4, 74], [885, 2, 56]]) pagoda(cx, tiers, w);
  });

  strip('bg-cloudband', STRIP_H.cloudband, (c) => {
    const body = vertical(c, 20, 110, [[0, css('cloud')], [1, css('violetMid')]]);
    puffs(c, 31, 34, 62, [18, 38], body, css('cloudRim'));
    c.fillStyle = body;
    c.fillRect(0, 74, W, 46);
  });

  // ABOVE THE CLOUDS: two rows of cloud tops, pink with the first light.
  strip('bg-cloudsea', STRIP_H.cloudsea, (c) => {
    const back = vertical(c, 20, 120, [[0, css('dawnLow')], [1, css('dawnCloud')]]);
    puffs(c, 41, 52, 72, [28, 52], back, css('dawnCloudRim', 0.8));
    c.fillStyle = back;
    c.fillRect(0, 92, W, 130);
    const front = vertical(c, 70, 200, [[0, css('dawnCloud')], [1, css('violetMid')]]);
    puffs(c, 43, 44, 128, [24, 44], front, css('dawnCloudRim'));
    c.fillStyle = front;
    c.fillRect(0, 142, W, 80);
  });

  strip('bg-wisps', STRIP_H.wisps, (c) => {
    const r = rng(53);
    const wisps = Array.from({ length: 8 }, () => ({ x: r() * W, y: 15 + r() * 60, len: 60 + r() * 110 }));
    c.filter = 'blur(3px)';
    c.fillStyle = css('dawnCloudRim', 0.6);
    wrapped(c, W, () => {
      for (const { x, y, len } of wisps) {
        c.beginPath();
        c.ellipse(x, y, len / 2, 3.5, 0, 0, Math.PI * 2);
        c.ellipse(x + len * 0.15, y - 4, len / 4, 3, 0, 0, Math.PI * 2);
        c.fill();
      }
    });
    c.filter = 'none';
  });

  // A falling leaf, painted white so each one can be given its own colour.
  paint(scene, 'leaf', 12, 8, (c) => {
    c.beginPath();
    c.moveTo(0.5, 4);
    c.quadraticCurveTo(5, -1.5, 11.5, 4);
    c.quadraticCurveTo(5, 9.5, 0.5, 4);
    c.fillStyle = css('white');
    c.fill();
  });
}
