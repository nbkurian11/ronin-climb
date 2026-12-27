import Phaser from 'phaser';
import { fit, paint } from '../art/paint';
import { css } from '../config/palette';

/**
 * A dark, see-through UI box with rounded corners. Every HUD element and menu sits on
 * one of these, so text never lands directly on top of the level.
 */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.84): Phaser.GameObjects.Image {
  const key = `panel-${Math.ceil(w)}x${Math.ceil(h)}-${alpha}`;
  // Painted once for each size, with 1 pixel to spare for the border.
  if (!scene.textures.exists(key))
    paint(scene, key, Math.ceil(w) + 2, Math.ceil(h) + 2, (c) => {
      c.beginPath();
      c.roundRect(1, 1, Math.ceil(w), Math.ceil(h), 10);
      c.fillStyle = css('ink', alpha);
      c.fill();
      c.strokeStyle = css('tan', 0.55);
      c.lineWidth = 1.5;
      c.stroke();
    });
  return fit(scene.add.image(x - 1, y - 1, key).setOrigin(0));
}
