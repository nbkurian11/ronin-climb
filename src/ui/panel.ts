import Phaser from 'phaser';
import { PALETTE, PX } from '../config/palette';

/**
 * A dark UI box with a 1-art-pixel border and cut corners (the classic pixel-art
 * "rounded" corner). Every HUD element and menu sits on one of these, so text
 * never lands directly on top of the level.
 */
export function panel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.85,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(PALETTE.ink, alpha);
  g.fillRect(PX, 0, w - 2 * PX, h); // body, minus the corner pixels
  g.fillRect(0, PX, w, h - 2 * PX);
  g.fillStyle(PALETTE.haze, 1);
  g.fillRect(2 * PX, 0, w - 4 * PX, PX); // top border
  g.fillRect(2 * PX, h - PX, w - 4 * PX, PX); // bottom border
  g.fillRect(0, 2 * PX, PX, h - 4 * PX); // left border
  g.fillRect(w - PX, 2 * PX, PX, h - 4 * PX); // right border
  g.fillRect(PX, PX, PX, PX); // the four corner pixels
  g.fillRect(w - 2 * PX, PX, PX, PX);
  g.fillRect(PX, h - 2 * PX, PX, PX);
  g.fillRect(w - 2 * PX, h - 2 * PX, PX, PX);
  return g;
}
