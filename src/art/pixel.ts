import Phaser from 'phaser';
import { css, PX, type ColorName } from '../config/palette';

// Helpers for drawing pixel art in code. Every coordinate here is in ART pixels;
// one art pixel becomes a PX x PX square on screen, so all art shares one pixel size.

export interface Art {
  /** Size in art pixels. */
  w: number;
  h: number;
  dot(x: number, y: number, color: ColorName): void;
  rect(x: number, y: number, w: number, h: number, color: ColorName): void;
  /**
   * Paint a picture written as text rows. Each character maps to a palette colour
   * via `key`; '.' is transparent. `outline` draws a 1-pixel border around the shape.
   */
  rows(rows: string[], key: Record<string, ColorName>, opts?: { x?: number; y?: number; outline?: ColorName }): void;
  /**
   * Paint a boolean grid as a silhouette: `body` colour, plus a 1-pixel `rim`
   * on every filled pixel whose upper neighbour is empty (looks like moonlight on the top edge).
   */
  silhouette(grid: Grid, body: ColorName, rim?: ColorName): void;
}

/** Create a texture `key` of w x h art pixels and draw into it. */
export function makeArt(scene: Phaser.Scene, key: string, w: number, h: number, draw: (a: Art) => void) {
  const tex = scene.textures.createCanvas(key, w * PX, h * PX)!;
  const c = tex.getContext();
  const rect = (x: number, y: number, rw: number, rh: number, color: ColorName) => {
    c.fillStyle = css(color);
    c.fillRect(x * PX, y * PX, rw * PX, rh * PX);
  };
  const a: Art = {
    w,
    h,
    rect,
    dot: (x, y, color) => rect(x, y, 1, 1, color),
    rows(rows, key, opts = {}) {
      const ox = opts.x ?? 0;
      const oy = opts.y ?? 0;
      rows.forEach((r, i) => {
        if (r.length !== rows[0].length) throw new Error(`art row ${i} is ${r.length} wide, expected ${rows[0].length}`);
      });
      const filled = (x: number, y: number) => rows[y]?.[x] !== undefined && rows[y][x] !== '.';
      if (opts.outline) {
        for (let y = -1; y <= rows.length; y++)
          for (let x = -1; x <= rows[0].length; x++)
            if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)))
              rect(ox + x, oy + y, 1, 1, opts.outline);
      }
      rows.forEach((r, y) =>
        [...r].forEach((ch, x) => {
          if (ch === '.') return;
          const color = key[ch];
          if (!color) throw new Error(`art: no colour for '${ch}'`);
          rect(ox + x, oy + y, 1, 1, color);
        }),
      );
    },
    silhouette(grid, body, rim) {
      for (let y = 0; y < grid.h; y++)
        for (let x = 0; x < grid.w; x++) {
          if (!grid.get(x, y)) continue;
          rect(x, y, 1, 1, rim && !grid.get(x, y - 1) ? rim : body);
        }
    },
  };
  draw(a);
  tex.refresh();
  return tex;
}

/**
 * A grid of on/off pixels that WRAPS horizontally, so shapes drawn past the right
 * edge continue on the left. That makes background strips tile seamlessly.
 */
export class Grid {
  private cells: Uint8Array;
  constructor(public w: number, public h: number) {
    this.cells = new Uint8Array(w * h);
  }
  private wrapX(x: number) {
    return ((Math.round(x) % this.w) + this.w) % this.w;
  }
  set(x: number, y: number): void {
    y = Math.round(y);
    if (y < 0 || y >= this.h) return;
    this.cells[y * this.w + this.wrapX(x)] = 1;
  }
  get(x: number, y: number): boolean {
    if (y < 0 || y >= this.h) return false;
    return this.cells[y * this.w + this.wrapX(x)] === 1;
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j);
  }
  fillCircle(cx: number, cy: number, r: number): void {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.8) this.set(cx + x, cy + y);
  }
  /** Fill each column from `top(x)` down to the bottom of the grid. */
  fillBelow(top: (x: number) => number): void {
    for (let x = 0; x < this.w; x++) for (let y = Math.round(top(x)); y < this.h; y++) this.set(x, y);
  }
  line(x0: number, y0: number, x1: number, y1: number): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) this.set(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
  }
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

/** A sine wave that repeats exactly `k` times across `w`, so strips tile without a seam. */
export const wave = (x: number, w: number, k: number, phase = 0) => Math.sin((2 * Math.PI * k * x) / w + phase);
