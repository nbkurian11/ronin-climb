import Phaser from 'phaser';
import type { ColorName } from '../config/palette';
import { Grid, makeArt, rng, wave } from './pixel';

// Background strips. Each is 480 art pixels wide (960 on screen = one screen)
// and tiles seamlessly left-right. The three areas have their own colours (see palette.ts):
// sunset in the field, violet night over the rooftops, dawn above the clouds.
const W = 480;
const H = 270;

/** A sky's colours from top to horizon. Each fades into the next between the given rows. */
type SkyStop = [row: number, color: ColorName];
const SKIES: Record<string, SkyStop[]> = {
  'bg-sky-field': [[10, 'sunsetTop'], [110, 'sunsetMid'], [180, 'sunsetLow'], [240, 'sunsetGlow']],
  'bg-sky-roofs': [[20, 'violetTop'], [140, 'violetMid'], [250, 'violetLow']],
  'bg-sky-sky': [[10, 'dawnTop'], [110, 'dawnMid'], [190, 'dawnLow'], [250, 'dawnGlow']],
};

export function createBackgroundArt(scene: Phaser.Scene): void {
  // Pixel art can't use smooth gradients, so we use ORDERED DITHERING: each pixel compares
  // how far it is through the fade (0..1) with a value from a 4x4 Bayer pattern and picks
  // one colour or the other. From far away, the mix of pixels reads as a smooth blend.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (const [key, stops] of Object.entries(SKIES))
    makeArt(scene, key, W, H, (a) => {
      for (let y = 0; y < H; y++) {
        const next = stops.findIndex(([row]) => row > y);
        const [y1, to] = stops[next === -1 ? stops.length - 1 : next];
        const [y0, from] = next === -1 ? [y1, to] : stops[Math.max(0, next - 1)];
        const t = y1 === y0 ? 1 : (y - y0) / (y1 - y0);
        for (let x = 0; x < W; x++) a.dot(x, y, t > (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? to : from);
      }
    });

  // Stars: single pixels, mostly dim.
  makeArt(scene, 'bg-stars', W, 270, (a) => {
    const r = rng(7);
    for (let i = 0; i < 140; i++) {
      const roll = r();
      a.dot(Math.floor(r() * W), Math.floor(r() * 230), roll < 0.08 ? 'moon' : roll < 0.4 ? 'dawnCloudRim' : 'cloudRim');
    }
  });

  // The moon: a pixel disc with a couple of craters and a dithered halo.
  makeArt(scene, 'bg-moon', 48, 48, (a) => {
    const c = 24;
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
        if (d <= 17) a.dot(x, y, 'moon');
        else if (d <= 22 && (x + y) % 2 === 0) a.dot(x, y, 'cloudRim');
      }
    a.rect(16, 14, 4, 3, 'stoneLight');
    a.rect(27, 24, 5, 4, 'stoneLight');
    a.rect(20, 30, 3, 2, 'stoneLight');
  });

  // Far mountains (shared by the field and rooftops): hazy purple.
  makeArt(scene, 'bg-mountains', W, 170, (a) => {
    const g = new Grid(W, 170);
    g.fillBelow((x) => 70 + 24 * wave(x, W, 2, 0.7) + 14 * wave(x, W, 5, 2.1) + 6 * Math.abs(wave(x, W, 13, 4)));
    a.silhouette(g, 'peak', 'peakRim');
  });

  // FIELD: rolling hills with round trees and pines.
  makeArt(scene, 'bg-hills', W, 110, (a) => {
    const g = new Grid(W, 110);
    const ridge = (x: number) => 55 + 9 * wave(x, W, 3) + 5 * wave(x, W, 7, 1);
    g.fillBelow(ridge);
    const r = rng(11);
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(r() * W);
      const size = 4 + Math.floor(r() * 6);
      if (r() < 0.5) {
        g.fillCircle(x, ridge(x) - size, size); // round tree
      } else {
        for (let k = 0; k < size * 2; k++) g.fillRect(x - Math.floor(k / 2.5), ridge(x) - size * 2 + k, 1 + Math.floor(k / 1.25), 1); // pine
      }
    }
    a.silhouette(g, 'hill', 'hillRim');
  });

  // FIELD: tall susuki (pampas) grass with feathery plumes, the classic moon-viewing plant.
  makeArt(scene, 'bg-grass', W, 64, (a) => {
    const g = new Grid(W, 64);
    g.fillRect(0, 56, W, 8);
    const r = rng(23);
    for (let x = 0; x < W; x++) {
      if (r() > 0.6) continue;
      const h = 8 + Math.floor(r() * 26);
      const lean = Math.round((r() - 0.5) * 8);
      g.line(x, 56, x + lean, 56 - h);
      if (h > 20 && r() < 0.18) {
        const dir = lean >= 0 ? 1 : -1;
        const tx = x + lean;
        const ty = 56 - h;
        g.fillRect(tx, ty, 1, 5);
        g.fillRect(tx + dir, ty + 1, 1, 4);
        g.fillRect(tx + 2 * dir, ty + 2, 1, 3);
      }
    }
    a.silhouette(g, 'grass', 'grassRim');
  });

  // ROOFTOPS: pagodas and houses, some with a light on.
  makeArt(scene, 'bg-pagodas', W, 130, (a) => {
    const g = new Grid(W, 130);
    const ground = 118;
    g.fillRect(0, ground, W, 130 - ground);
    const windows: [number, number][] = [];
    const lamps = rng(67);
    /** Light some of the windows in a wall whose top edge is at y. */
    const light = (cx: number, w: number, y: number) => {
      for (let x = cx - w / 2 + 4; x <= cx + w / 2 - 6; x += 6) if (lamps() < 0.45) windows.push([Math.round(x), y + 4]);
    };
    const pagoda = (cx: number, tiers: number, baseW: number) => {
      let y = ground;
      for (let i = 0; i < tiers; i++) {
        const bw = Math.round(baseW * (1 - 0.13 * i));
        g.fillRect(cx - bw / 2, y - 10, bw, 10); // walls
        light(cx, bw, y - 10);
        const rw = bw + 14;
        g.fillRect(cx - rw / 2, y - 13, rw, 3); // roof
        g.fillRect(cx - rw / 2 - 1, y - 15, 2, 2); // upturned eave tips
        g.fillRect(cx + rw / 2 - 1, y - 15, 2, 2);
        y -= 15;
      }
      g.fillRect(cx, y - 12, 1, 12); // spire
      g.fillRect(cx - 1, y - 6, 3, 1);
    };
    const house = (cx: number, w: number) => {
      g.fillRect(cx - w / 2, ground - 10, w, 10);
      light(cx, w, ground - 10);
      for (let k = 0; k < 7; k++) g.fillRect(cx - w / 2 - 3 + k, ground - 10 - k, w + 6 - 2 * k, 1);
    };
    pagoda(50, 5, 40);
    house(110, 26);
    house(140, 18);
    pagoda(205, 3, 30);
    house(262, 30);
    pagoda(330, 4, 36);
    house(395, 22);
    pagoda(445, 2, 26);
    a.silhouette(g, 'tower', 'towerRim');
    for (const [x, y] of windows) a.rect(x, y, 2, 3, 'window');
  });

  // ROOFTOPS: a band of low cloud drifting in front of the pagodas.
  makeArt(scene, 'bg-cloudband', W, 50, (a) => {
    const g = new Grid(W, 50);
    const r = rng(31);
    for (let x = 0; x < W; x += 14) g.fillCircle(x + r() * 8, 30 + r() * 4, 7 + Math.floor(r() * 8));
    g.fillRect(0, 32, W, 18);
    a.silhouette(g, 'cloud', 'cloudRim');
  });

  // ABOVE THE CLOUDS: a sea of cloud tops, pink with the first light.
  makeArt(scene, 'bg-cloudsea', W, 100, (a) => {
    const g = new Grid(W, 100);
    const r = rng(41);
    for (let x = 0; x < W; x += 20) g.fillCircle(x + r() * 10, 42 + r() * 8, 10 + Math.floor(r() * 12));
    g.fillRect(0, 48, W, 52);
    a.silhouette(g, 'dawnCloud', 'dawnCloudRim');
  });

  // ABOVE THE CLOUDS: thin wisps drifting past.
  makeArt(scene, 'bg-wisps', W, 40, (a) => {
    const r = rng(53);
    for (let i = 0; i < 7; i++) {
      const x = Math.floor(r() * W);
      const y = 6 + Math.floor(r() * 28);
      const len = 30 + Math.floor(r() * 50);
      a.rect(x, y, len, 2, 'dawnCloudRim');
      a.rect(x + 6, y - 1, len - 14, 1, 'dawnCloudRim');
      if (x + len > W) a.rect(0, y, x + len - W, 2, 'dawnCloudRim'); // wrap
    }
  });
}
