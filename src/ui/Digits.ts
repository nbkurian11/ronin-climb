import Phaser from 'phaser';
import { fit, paint } from '../art/paint';
import { css, type ColorName } from '../config/palette';
import { STYLES } from './text';

const LETTERS = '0123456789:.';
const PAD = 4; // room for the shadow

/**
 * Numbers that change all the time, like the timer. Normal text is painted again and sent to
 * the graphics chip on every change. Here each digit is painted once, and changing the number
 * only picks other pictures.
 */
export class Digits {
  private images: Phaser.GameObjects.Image[] = [];
  private widths: Record<string, number> = {};
  private key: string;
  private shown = '';

  constructor(
    private scene: Phaser.Scene,
    private x: number,
    private y: number,
    color: ColorName,
    private setUp: (o: Phaser.GameObjects.Image) => void,
  ) {
    this.key = `digits-${color}`;
    const { fontFamily, fontSize } = STYLES.body;
    const ruler = document.createElement('canvas').getContext('2d')!;
    ruler.font = `${fontSize} ${fontFamily}`;
    for (const ch of LETTERS) this.widths[ch] = ruler.measureText(ch).width;
    if (scene.textures.exists(this.key)) return;

    const cell = Math.ceil(Math.max(...Object.values(this.widths))) + PAD * 2;
    const tall = ruler.measureText('|M\u00c3\u2030qgy'); // what Phaser measures its own text by, so both line up
    const baseline = Math.round(tall.actualBoundingBoxAscent) + PAD;
    const height = Math.ceil(baseline + tall.actualBoundingBoxDescent) + PAD;
    paint(scene, this.key, cell * LETTERS.length, height, (c) => {
      const scale = c.getTransform().a;
      c.font = ruler.font;
      c.fillStyle = css(color);
      c.shadowColor = css('ink', 0.75);
      c.shadowBlur = 3 * scale; // shadows ignore the canvas's scale
      c.shadowOffsetY = 1.5 * scale;
      [...LETTERS].forEach((ch, i) => c.fillText(ch, i * cell + PAD, baseline));
    });
    const texture = scene.textures.get(this.key);
    const { width, height: h } = texture.getSourceImage();
    [...LETTERS].forEach((ch, i) => texture.add(ch, 0, (i * width) / LETTERS.length, 0, width / LETTERS.length, h));
  }

  show(words: string): void {
    if (words === this.shown) return;
    let x = this.x;
    [...words].forEach((ch, i) => {
      let image = this.images[i];
      if (!image) {
        image = this.images[i] = fit(this.scene.add.image(0, this.y, this.key, ch).setOrigin(0));
        this.setUp(image);
      }
      if (ch !== this.shown[i]) image.setFrame(ch, false, false);
      image.setVisible(true).x = x;
      x += this.widths[ch];
    });
    for (const spare of this.images.slice(words.length)) spare.setVisible(false);
    this.shown = words;
  }
}
