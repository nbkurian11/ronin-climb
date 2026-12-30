import Phaser from 'phaser';
import { css, type ColorName } from '../config/palette';
import { RES } from '../config/view';

// Helpers for painting smooth art in code with the browser's canvas API.
// Every coordinate is in view units; the canvas is RES times bigger, so edges stay sharp.

export type Ctx = CanvasRenderingContext2D;
export type Pt = [x: number, y: number];

/** Create a texture `key` of w x h view units and paint into it. */
export function paint(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void, scale = RES): void {
  const tex = scene.textures.createCanvas(key, Math.ceil(w * scale - 0.001), Math.ceil(h * scale - 0.001))!;
  const c = tex.getContext();
  c.scale(scale, scale);
  c.lineCap = c.lineJoin = 'round';
  draw(c);
  tex.refresh();
}

/** Show a painted texture at its intended size. */
export const fit = <T extends Phaser.GameObjects.Components.Transform>(o: T): T => o.setScale(1 / RES);

/** A top-to-bottom gradient. Stops are [position 0..1, colour]. */
export function vertical(c: Ctx, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

/** A soft round glow that fades to nothing at radius r. */
export function glow(c: Ctx, x: number, y: number, r: number, inner: string, outer: string): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

export function polygon(c: Ctx, points: Pt[]): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

/** Fill everything below an outline. */
export function land(c: Ctx, w: number, h: number, top: (x: number) => number, fill: string | CanvasGradient): void {
  const line: Pt[] = [];
  for (let x = -4; x <= w + 4; x += 2) line.push([x, top(x)]);
  polygon(c, [...line, [w + 4, h], [-4, h]]);
  c.fillStyle = fill;
  c.fill();
}

/**
 * Draw a character with a thin light edge around the whole outline, so it stands out from
 * busy scenery. The picture is stamped in one flat colour, nudged in every direction,
 * and then drawn normally on top.
 */
export function haloed(c: Ctx, color: string, width: number, draw: (c: Ctx) => void): void {
  const layer = () => {
    const canvas = document.createElement('canvas');
    canvas.width = c.canvas.width;
    canvas.height = c.canvas.height;
    return canvas.getContext('2d')!;
  };
  const figure = layer();
  figure.scale(RES, RES);
  figure.lineCap = figure.lineJoin = 'round';
  draw(figure);
  const flat = layer();
  flat.drawImage(figure.canvas, 0, 0);
  flat.globalCompositeOperation = 'source-in'; // recolour only what's already drawn
  flat.fillStyle = color;
  flat.fillRect(0, 0, flat.canvas.width, flat.canvas.height);

  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0); // whole canvases line up pixel for pixel
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    c.drawImage(flat.canvas, Math.cos(angle) * width * RES, Math.sin(angle) * width * RES);
  }
  c.drawImage(figure.canvas, 0, 0);
  c.restore();
}

/** Small seeded random number generator, so the "random" scenery is the same every run. */
export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A random landscape outline, from -1 to 1, that repeats every `width`.
 * Several layers of random points are added up, each with twice the points and less height.
 * `smooth` rounds it into hills; otherwise it has the straight slopes of mountains.
 */
export function ridge(seed: number, width: number, points: number, layers: number, smooth = false) {
  const r = rng(seed);
  const octaves = Array.from({ length: layers }, (_, i) => Array.from({ length: points * 2 ** i }, () => r() * 2 - 1));
  return (x: number): number => {
    let sum = 0;
    octaves.forEach((heights, i) => {
      const p = ((((x % width) + width) % width) / width) * heights.length;
      const a = Math.floor(p) % heights.length;
      let t = p - Math.floor(p);
      if (smooth) t = t * t * (3 - 2 * t);
      sum += (heights[a] * (1 - t) + heights[(a + 1) % heights.length] * t) * 0.5 ** i;
    });
    return sum / 1.6;
  };
}

// --- Puppet parts, shared by the ronin and the oni ---

/** The middle joint of a two-part limb, bending toward `side` (1 = forward, -1 = back). */
export function joint([ax, ay]: Pt, [bx, by]: Pt, length: number, side: number): Pt {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const out = Math.sqrt(Math.max(0, length * length - (d * d) / 4)) * side;
  return [(ax + bx) / 2 + (dy / d) * out, (ay + by) / 2 - (dx / d) * out];
}

const OUTLINE = css('ink', 0.9);

/** Fill the current path with a thin dark outline, which keeps characters readable on any sky. */
export function shape(c: Ctx, fill: string | CanvasGradient): void {
  c.lineWidth = 1.3;
  c.strokeStyle = OUTLINE;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
}

export function limb(c: Ctx, points: Pt[], width: number, color: ColorName): void {
  for (const [w, stroke] of [[width + 1.3, OUTLINE], [width, css(color)]] as const) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineWidth = w;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
