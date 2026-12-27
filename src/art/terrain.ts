import Phaser from 'phaser';
import { css, type ColorName } from '../config/palette';
import { RES } from '../config/view';
import { LEVEL_1, TILE } from '../levels/level1';
import { fit, paint, polygon, rng, vertical, type Ctx } from './paint';

// Paints the solid parts of the level. This is only the PICTURE: collisions come from an
// invisible tilemap in GameScene, so the art can overhang and curve without changing play.
// The level is cut into chunks because one giant texture would be too tall for some computers.
const CHUNK_ROWS = 11;
const COLS = LEVEL_1[0].length;
const at = (c: number, r: number) => LEVEL_1[r]?.[c] ?? '#';

type Theme = { top: ColorName; light: ColorName; grass: boolean };
/** Dry grass in the field, tiles on the rooftops, and snow above the clouds. */
function theme(r: number): Theme {
  const height = LEVEL_1.length - 1 - r;
  if (height < 34) return { top: 'strawGrass', light: 'strawTip', grass: true };
  if (height < 58) return { top: 'roofTile', light: 'roofLight', grass: false };
  return { top: 'snow', light: 'white', grass: false };
}

function rock(c: Ctx, col: number, r: number): void {
  const x = col * TILE;
  const y = r * TILE;
  c.fillStyle = css('stoneDark');
  c.fillRect(x - 0.5, y - 0.5, TILE + 1, TILE + 1);
  // Two courses of stone blocks per tile. Every other course is shifted by half a block.
  c.save();
  c.beginPath();
  c.rect(x, y, TILE, TILE);
  c.clip();
  for (let course = 0; course < 2; course++) {
    const by = y + course * 16;
    for (let i = -1; i < 1 + course; i++) {
      const bx = x + (course ? i * TILE + 16 : i * TILE + TILE);
      const shade = rng(Math.round(bx) * 31 + by * 17)(); // same block, same shade in both tiles
      const g = vertical(c, by, by + 16, [[0, css('stoneLight', 0.35 + shade * 0.3)], [0.25, css('stone', 0.95)], [1, css('stone', 0.45 + shade * 0.3)]]);
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(bx + 0.8, by + 0.8, TILE - 1.6, 14.4, 3.5);
      c.fill();
    }
  }
  c.restore();
}

/** The part you stand on: always bright, so it's clear where you can land. */
function surface(c: Ctx, col: number, r: number): void {
  const { top, light, grass } = theme(r);
  const x = col * TILE;
  const y = r * TILE;
  const rand = rng(col * 57 + r * 311);
  c.fillStyle = vertical(c, y, y + 11, [[0, css(light)], [0.3, css(top)], [1, css(top, 0.85)]]);
  c.beginPath(); // an uneven lower edge that hangs over the stone
  c.moveTo(x - 0.5, y);
  c.lineTo(x + TILE + 0.5, y);
  c.lineTo(x + TILE + 0.5, y + 5);
  for (let i = 4; i > 0; i--) {
    const px = x + ((i - 1) * TILE) / 4;
    c.quadraticCurveTo(px + 4, y + 7 + rand() * 7, px - (i === 1 ? 0.5 : 0), y + 5);
  }
  c.closePath();
  c.fill();
  if (!grass || at(col, r - 1) === '^') return;
  c.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    const gx = x + rand() * TILE;
    c.strokeStyle = css(rand() < 0.5 ? 'strawTip' : 'strawGrass');
    c.beginPath();
    c.moveTo(gx, y + 1);
    c.quadraticCurveTo(gx, y - 3, gx + (rand() - 0.5) * 6, y - 3 - rand() * 4);
    c.stroke();
  }
}

function ledge(c: Ctx, col: number, r: number): void {
  const x = col * TILE;
  const y = r * TILE;
  const first = at(col - 1, r) !== '=';
  const last = at(col + 1, r) !== '=';
  const rand = rng(col * 73 + r * 19);
  c.fillStyle = vertical(c, y + 9, y + 20, [[0, css('woodDark')], [1, css('wood')]]);
  polygon(c, [[x + 11, y + 9], [x + 21, y + 9], [x + 18, y + 19], [x + 14, y + 19]]); // bracket
  c.fill();
  c.fillStyle = vertical(c, y, y + 11, [[0, css('moon')], [0.2, css('moon')], [0.26, css('tan')], [0.34, css('wood')], [1, css('wood')]]);
  c.beginPath();
  c.roundRect(x, y, TILE, 11, [first ? 4 : 0, last ? 4 : 0, last ? 4 : 0, first ? 4 : 0]);
  c.fill();
  c.strokeStyle = css('woodDark', 0.45); // grain
  c.lineWidth = 0.7;
  for (const gy of [4.5, 7]) {
    const gx = x + rand() * 10;
    c.beginPath();
    c.moveTo(gx, y + gy);
    c.quadraticCurveTo(gx + 8, y + gy + 1, gx + 12 + rand() * 9, y + gy);
    c.stroke();
  }
  if (last) return;
  c.strokeStyle = css('woodDark', 0.7); // gap between planks
  c.beginPath();
  c.moveTo(x + TILE, y + 1.5);
  c.lineTo(x + TILE, y + 10);
  c.stroke();
}

function spikes(c: Ctx, col: number, r: number): void {
  const w = TILE / 3;
  const floor = (r + 1) * TILE;
  for (let i = 0; i < 3; i++) {
    const x = col * TILE + i * w;
    const tip = floor - 15;
    polygon(c, [[x + 1, floor], [x + w / 2, tip], [x + w / 2, floor]]);
    c.fillStyle = css('white');
    c.fill();
    polygon(c, [[x + w / 2, floor], [x + w / 2, tip], [x + w - 1, floor]]);
    c.fillStyle = css('stoneLight');
    c.fill();
    polygon(c, [[x + 1, floor], [x + w / 2, tip], [x + w - 1, floor]]);
    c.strokeStyle = css('ink', 0.7);
    c.lineWidth = 0.9;
    c.stroke();
  }
}

export function createTerrainArt(scene: Phaser.Scene): void {
  for (let start = 0; start < LEVEL_1.length; start += CHUNK_ROWS)
    paint(scene, `terrain-${start}`, COLS * TILE, CHUNK_ROWS * TILE, (c) => {
      c.translate(0, -start * TILE);
      // One row extra each side, because grass and overhangs cross into the next chunk.
      const each = (ch: string, draw: (c: Ctx, col: number, r: number) => void) => {
        for (let r = start - 1; r <= start + CHUNK_ROWS; r++)
          for (let col = 0; col < COLS; col++) if (LEVEL_1[r] && at(col, r) === ch) draw(c, col, r);
      };
      each('#', rock);
      each('=', ledge);
      each('#', (_, col, r) => r > 0 && at(col, r - 1) !== '#' && surface(c, col, r));
      each('^', spikes); // last, so nothing ever hides them
    });
}

/**
 * Show the level. Most of each chunk is empty air, and drawing empty pixels still costs time,
 * so only the parts with something in them are shown. The pieces never overlap.
 */
export function addTerrain(scene: Phaser.Scene): void {
  // Grass and overhangs reach into the tile above and below, so those count as filled too.
  const filled = (col: number, r: number) => [r - 1, r, r + 1].some((row) => LEVEL_1[row] && '#=^'.includes(at(col, row)));
  for (let start = 0; start < LEVEL_1.length; start += CHUNK_ROWS) {
    const key = `terrain-${start}`;
    const texture = scene.textures.get(key);
    for (let r = start; r < Math.min(start + CHUNK_ROWS, LEVEL_1.length); r++)
      for (let col = 0; col < COLS; col++) {
        if (!filled(col, r)) continue;
        const from = col;
        while (col + 1 < COLS && filled(col + 1, r)) col++;
        const frame = `${from},${r}`;
        if (!texture.has(frame)) texture.add(frame, 0, from * TILE * RES, (r - start) * TILE * RES, (col + 1 - from) * TILE * RES, TILE * RES);
        fit(scene.add.image(from * TILE, r * TILE, key, frame).setOrigin(0));
      }
  }
}
