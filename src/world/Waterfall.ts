import Phaser from 'phaser';
import { fit } from '../art/paint';
import { CLIFF, LOWER, UPPER } from '../art/waterfall';
import { RES } from '../config/view';

/** The moving waterfall behind the field: cliff, two falls, spray and drifting mist. */
export class Waterfall {
  /** Water and mist are kept a bit see-through, so the bright water doesn't hide the player. */
  private static readonly WATER_STRENGTH = 0.6;
  private parts: (Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.AlphaSingle & Phaser.GameObjects.Components.Visible)[] = [];
  private water: { strip: Phaser.GameObjects.TileSprite; speed: number }[] = [];

  /**
   * @param x, bottom  middle and foot of the cliff
   * @param factor     parallax, like the other background layers
   */
  constructor(scene: Phaser.Scene, x: number, bottom: number, factor: number, depth: number) {
    const top = bottom - CLIFF.h;
    const add = <T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.AlphaSingle & Phaser.GameObjects.Components.Visible & Phaser.GameObjects.Components.Depth & Phaser.GameObjects.Components.ScrollFactor>(o: T, d: number) => {
      o.setScrollFactor(factor).setDepth(depth + d);
      this.parts.push(o);
      return o;
    };
    add(fit(scene.add.image(x, bottom, 'cliff').setOrigin(0.5, 1)), 0);

    // Each fall has slow broad water at the back and quick bright streaks in front.
    for (const f of [UPPER, LOWER])
      for (const [key, speed] of [['water-back', 190], ['water-front', 330]] as const) {
        const strip = scene.add
          .tileSprite(x, top + f.top, f.w, f.bottom - f.top, key)
          .setOrigin(0.5, 0)
          .setTileScale(f.w / LOWER.w / RES, 1 / RES); // squeeze the strip to this fall's width
        add(strip, 0.1);
        this.water.push({ strip, speed: speed * (f === LOWER ? 1.15 : 1) });
      }
    add(fit(scene.add.image(x, bottom, 'cliff-rocks').setOrigin(0.5, 1)), 0.2);

    for (const [f, amount] of [[UPPER, 1], [LOWER, 2]] as const) {
      const y = top + f.bottom;
      const across = { min: -f.w / 2, max: f.w / 2 };
      const mist = scene.add.particles(x, y, 'mist', {
        x: across,
        speedX: { min: -14, max: 14 },
        speedY: { min: -26, max: -6 },
        scale: { start: 0.35, end: 0.5 + 0.4 * amount },
        alpha: { start: 0.55, end: 0 },
        lifespan: 2200,
        frequency: 150 / amount,
        advance: 2200, // start with the mist already there
      });
      const spray = scene.add.particles(x, y, 'drop', {
        x: across,
        speedX: { min: -45, max: 45 },
        speedY: { min: -85, max: -25 },
        gravityY: 190,
        scale: { start: 0.55, end: 0.15 },
        alpha: { start: 0.9, end: 0 },
        lifespan: 800,
        frequency: 45 / amount,
      });
      add(spray, 0.3);
      add(mist, 0.3);
    }
  }

  update(deltaMs: number, alpha: number): void {
    for (const p of this.parts) {
      const solid = p instanceof Phaser.GameObjects.Image; // the cliff and rocks
      p.setAlpha(solid ? alpha : alpha * Waterfall.WATER_STRENGTH).setVisible(alpha > 0.01);
    }
    if (alpha > 0.01) for (const { strip, speed } of this.water) strip.tilePositionY -= (speed * deltaMs * RES) / 1000;
  }
}
