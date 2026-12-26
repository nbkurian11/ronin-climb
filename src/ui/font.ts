import Phaser from 'phaser';
import { css, PX, type ColorName } from '../config/palette';

// A tiny 5x7 pixel font, drawn in code. Each glyph is 7 rows of 5 characters:
// '#' = filled pixel, '.' = empty. Text is upper-cased before drawing.
// Special glyphs: ^ = up triangle, < > | = left/right/up arrows, * = menu cursor.
const GLYPHS: Record<string, string> = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  B: '####./#...#/#...#/####./#...#/#...#/####.',
  C: '.###./#...#/#..../#..../#..../#...#/.###.',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.###./#...#/#..../#.###/#...#/#...#/.####',
  H: '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  I: '.###./..#../..#../..#../..#../..#../.###.',
  J: '..###/...#./...#./...#./#..#./#..#./.##..',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  W: '#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.',
  X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
  Z: '#####/....#/...#./..#../.#.../#..../#####',
  '0': '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  '1': '..#../.##../..#../..#../..#../..#../.###.',
  '2': '.###./#...#/....#/...#./..#../.#.../#####',
  '3': '####./....#/....#/.###./....#/....#/####.',
  '4': '...#./..##./.#.#./#..#./#####/...#./...#.',
  '5': '#####/#..../####./....#/....#/#...#/.###.',
  '6': '.###./#..../#..../####./#...#/#...#/.###.',
  '7': '#####/....#/...#./..#../.#.../.#.../.#...',
  '8': '.###./#...#/#...#/.###./#...#/#...#/.###.',
  '9': '.###./#...#/#...#/.####/....#/....#/.###.',
  ' ': '...../...../...../...../...../...../.....',
  '.': '...../...../...../...../...../.##../.##..',
  ':': '...../.##../.##../...../.##../.##../.....',
  '!': '..#../..#../..#../..#../..#../...../..#..',
  '?': '.###./#...#/....#/...#./..#../...../..#..',
  '-': '...../...../...../.###./...../...../.....',
  '+': '...../..#../..#../#####/..#../..#../.....',
  '=': '...../...../#####/...../#####/...../.....',
  '/': '....#/....#/...#./..#../.#.../#..../#....',
  "'": '..#../..#../...../...../...../...../.....',
  ',': '...../...../...../...../.##../..#../.#...',
  '(': '...#./..#../.#.../.#.../.#.../..#../...#.',
  ')': '.#.../..#../...#./...#./...#./..#../.#...',
  '^': '...../..#../.###./#####/...../...../.....',
  '<': '...../..#../.#.../#####/.#.../..#../.....',
  '>': '...../..#../...#./#####/...#./..#../.....',
  '|': '..#../.###./#.#.#/..#../..#../..#../..#..',
  '*': '...../.#.../.##../.###./.##../.#.../.....',
};

const CHARS = Object.keys(GLYPHS).join('');
const CELL_W = 6; // 5 pixels of glyph + 1 pixel gap (where the shadow goes)
const CELL_H = 8;
const PER_ROW = 16;

/** Font sizes: 1 = body text (one font pixel = one art pixel), 3 = titles. */
export type FontSize = 1 | 3;

const fontKey = (color: ColorName, size: FontSize) => `font-${color}-${size}`;

/**
 * Draws the glyph sheet for one colour + size as a texture, then tells Phaser
 * how to slice it into letters (RetroFont.Parse) and registers it as a bitmap font.
 */
export function createPixelFont(scene: Phaser.Scene, color: ColorName, size: FontSize = 1): void {
  const key = fontKey(color, size);
  const p = PX * size; // screen pixels per font pixel
  const rows = Math.ceil(CHARS.length / PER_ROW);
  const tex = scene.textures.createCanvas(key, PER_ROW * CELL_W * p, rows * CELL_H * p)!;
  const c = tex.getContext();

  [...CHARS].forEach((ch, i) => {
    const ox = (i % PER_ROW) * CELL_W * p;
    const oy = Math.floor(i / PER_ROW) * CELL_H * p;
    GLYPHS[ch].split('/').forEach((row, y) =>
      [...row].forEach((bit, x) => {
        if (bit !== '#') return;
        c.fillStyle = css('ink'); // 1-pixel drop shadow keeps text readable on anything
        c.fillRect(ox + (x + 1) * p, oy + (y + 1) * p, p, p);
      }),
    );
    GLYPHS[ch].split('/').forEach((row, y) =>
      [...row].forEach((bit, x) => {
        if (bit !== '#') return;
        c.fillStyle = css(color);
        c.fillRect(ox + x * p, oy + y * p, p, p);
      }),
    );
  });
  tex.refresh();

  const data = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: key,
    width: CELL_W * p,
    height: CELL_H * p,
    chars: CHARS,
    charsPerRow: PER_ROW,
    spacing: { x: 0, y: 0 },
    offset: { x: 0, y: 0 },
    lineSpacing: 2 * p,
  });
  scene.cache.bitmapFont.add(key, data);
}

/** Add pixel-font text. Text is upper-cased; unknown characters render as blanks. */
export function pixelText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color: ColorName = 'moon',
  size: FontSize = 1,
): Phaser.GameObjects.BitmapText {
  return scene.add.bitmapText(x, y, fontKey(color, size), text.toUpperCase());
}

/** Change a text object's colour by swapping it to that colour's font. */
export function setTextColor(t: Phaser.GameObjects.BitmapText, color: ColorName, size: FontSize = 1) {
  t.setFont(fontKey(color, size));
}

/** The colours/sizes the game uses; BootScene creates all of them once. */
export const FONT_VARIANTS: [ColorName, FontSize][] = [
  ['moon', 1],
  ['gold', 1],
  ['stoneLight', 1],
  ['moon', 3],
  ['gold', 3],
];
