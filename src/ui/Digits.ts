import Phaser from 'phaser';
import { paint } from '../art/paint';
import { css, type ColorName } from '../config/palette';
import { onRescale, pixels, RES } from '../config/view';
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
  private key = '';
  private shown = '';

  constructor(
    private scene: Phaser.Scene,
    private x: number,
    private y: number,
    private color: ColorName,
    private setUp: (o: Phaser.GameObjects.Image) => void,
  ) {
    this.paintAll();
    onRescale(scene, () => {
      if (!this.paintAll()) return;
      const words = this.shown;
      this.images.forEach((image) => image.destroy());
      this.images = [];
      this.shown = '';
      this.show(words);
    });
  }

  /** Paint the digits at the size they're shown, like SharpText. False if that's already done. */
  private paintAll(): boolean {
    const { scale } = pixels;
    const key = `digits-${this.color}-${scale.toFixed(4)}`;
    if (key === this.key) return false;
    const old = this.key;
    this.key = key;
    const { fontFamily, fontSize } = STYLES.body;
    const ruler = document.createElement('canvas').getContext('2d')!;
    ruler.font = `${fontSize} ${fontFamily}`;
    for (const ch of LETTERS) this.widths[ch] = ruler.measureText(ch).width;
    if (this.scene.textures.exists(key)) return true;
    // Sizes from earlier window shapes won't be needed again. Wait until nothing shows them.
    if (old) this.scene.time.delayedCall(0, () => this.key !== old && this.scene.textures.remove(old));

    const whole = (size: number) => Math.ceil(size * scale - 0.001) / scale; // up to the next whole pixel
    const cell = whole(Math.max(...Object.values(this.widths)) + PAD * 2);
    const tall = ruler.measureText('|M\u00c3\u2030qgy'); // what Phaser measures its own text by, so both line up
    const baseline = whole(Math.round(tall.actualBoundingBoxAscent) + PAD);
    const height = Math.ceil(baseline + tall.actualBoundingBoxDescent) + PAD;
    const draw = (c: CanvasRenderingContext2D) => {
      c.font = ruler.font;
      c.fillStyle = css(this.color);
      c.shadowColor = css('ink', 0.75);
      c.shadowBlur = (3 * scale) / RES;
      c.shadowOffsetY = (1.5 * scale) / RES;
      [...LETTERS].forEach((ch, i) => c.fillText(ch, i * cell + whole(PAD), baseline));
    };
    paint(this.scene, key, cell * LETTERS.length, height, draw, scale);
    const texture = this.scene.textures.get(key);
    const { width, height: h } = texture.getSourceImage();
    const w = width / LETTERS.length;
    [...LETTERS].forEach((ch, i) => texture.add(ch, 0, i * w, 0, w, h));
    return true;
  }

  show(words: string): void {
    if (words === this.shown) return;
    let x = this.x;
    [...words].forEach((ch, i) => {
      let image = this.images[i];
      if (!image) {
        image = this.images[i] = this.scene.add.image(0, this.y, this.key, ch).setOrigin(0).setScale(1 / pixels.scale);
        image.setVertexRoundMode('full');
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
