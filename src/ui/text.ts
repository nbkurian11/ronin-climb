import Phaser from 'phaser';
import title from '@fontsource/zen-antique/files/zen-antique-latin-400-normal.woff2';
import body from '@fontsource/zen-kaku-gothic-new/files/zen-kaku-gothic-new-latin-700-normal.woff2';
import { css, type ColorName } from '../config/palette';
import { RES } from '../config/view';

/** Load both fonts before the game starts. If one fails, a system font is used instead. */
export async function loadFonts(): Promise<void> {
  const fonts = [new FontFace('Ronin Title', `url(${title})`), new FontFace('Ronin Body', `url(${body})`)];
  await Promise.allSettled(fonts.map(async (f) => document.fonts.add(await f.load())));
}

/** Text sizes: body for almost everything, title for big headings. */
export const STYLES = {
  body: { fontFamily: '"Ronin Body", system-ui, sans-serif', fontSize: '17px' },
  title: { fontFamily: '"Ronin Title", Georgia, serif', fontSize: '50px' },
} as const;

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  words: string,
  color: ColorName = 'moon',
  size: keyof typeof STYLES = 'body',
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, words, { ...STYLES[size], color: css(color), resolution: RES, padding: { x: 4, y: 4 } });
  // Light words get a dark shadow. Dark words, used straight on the bright sky, get a soft light glow.
  if (color === 'ink') return t.setShadow(0, 0, css('sun', 0.9), size === 'title' ? 10 : 5, false, true);
  return t.setShadow(0, size === 'title' ? 3 : 1.5, css('ink', 0.75), size === 'title' ? 8 : 3, false, true);
}
