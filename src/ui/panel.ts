import Phaser from 'phaser';
import { PALETTE } from '../config/palette';

/**
 * A dark, see-through UI box with rounded corners. Every HUD element and menu sits on
 * one of these, so text never lands directly on top of the level.
 */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.72): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(PALETTE.ink, alpha);
  g.fillRoundedRect(0, 0, w, h, 10);
  g.lineStyle(1.5, PALETTE.cloudRim, 0.35);
  g.strokeRoundedRect(0, 0, w, h, 10);
  return g;
}
