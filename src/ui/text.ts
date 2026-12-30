import Phaser from 'phaser';
import title from '@fontsource/zen-antique/files/zen-antique-latin-400-normal.woff2';
import body from '@fontsource/zen-kaku-gothic-new/files/zen-kaku-gothic-new-latin-700-normal.woff2';
import { css, type ColorName } from '../config/palette';
import { pixels, RES } from '../config/view';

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

const PAD = 4; // room around the words for the shadow

/**
 * Text painted at exactly the size it's shown, one painted pixel for each screen pixel.
 * Stretching it, or placing it between two pixels, is what makes text blurry.
 */
export class SharpText extends Phaser.GameObjects.Text {
  declare private shade: { y: number; blur: number; color: string };

  constructor(scene: Phaser.Scene, x: number, y: number, words: string, style: Phaser.Types.GameObjects.Text.TextStyle, shade: SharpText['shade']) {
    super(scene, x, y, words, { ...style, padding: { x: PAD, y: PAD } });
    this.shade = shade;
    this.setVertexRoundMode('full'); // always start on a whole pixel
    this.sharpen();
    scene.add.existing(this);
  }

  /** Repaint for the current screen. Called when the window changes. */
  sharpen(): this {
    if (!this.shade) return this; // still being constructed
    const resolution = pixels.scale * this.scaleX;
    const { y, blur, color } = this.shade;
    const k = resolution / RES; // the browser draws shadows in real pixels, whatever the text's size
    this.style.resolution = resolution;
    return this.setShadow(0, y * k, color, blur * k, false, true); // this repaints it
  }

  override setScale(x?: number, y?: number): this {
    super.setScale(x, y);
    return this.sharpen();
  }

  /**
   * Widen the padding by parts of a pixel, so the letters stand on a whole pixel and the
   * painted picture is a whole number of pixels.
   */
  override updateText(): this {
    const { resolution, strokeThickness, metrics } = this.style as Phaser.GameObjects.TextStyle & { metrics?: { ascent: number } };
    const whole = (size: number) => Math.ceil(size * resolution - 0.001) / resolution;
    const padding = this.padding as { left: number; right: number; top: number; bottom: number };
    const baseline = Math.round(strokeThickness / 2 + (metrics?.ascent ?? 0)); // as Phaser places it
    padding.left = whole(PAD);
    padding.top = whole(PAD + baseline) - baseline;
    super.updateText();
    const right = whole(this.width - padding.right + PAD) - (this.width - padding.right) + 0.0001 / resolution;
    const bottom = whole(this.height - padding.bottom + PAD) - (this.height - padding.bottom) + 0.0001 / resolution;
    if (Math.abs(right - padding.right) < 1e-6 && Math.abs(bottom - padding.bottom) < 1e-6) return this;
    Object.assign(padding, { right, bottom });
    super.updateText();
    return this;
  }
}

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  words: string,
  color: ColorName = 'moon',
  size: keyof typeof STYLES = 'body',
): SharpText {
  const big = size === 'title';
  // Light words get a dark shadow. Dark words, used straight on the bright sky, get a soft light glow.
  const shade = color === 'ink' ? { y: 0, blur: big ? 10 : 5, color: css('sun', 0.9) } : { y: big ? 3 : 1.5, blur: big ? 8 : 3, color: css('ink', 0.75) };
  return new SharpText(scene, x, y, words, { ...STYLES[size], color: css(color) }, shade);
}
