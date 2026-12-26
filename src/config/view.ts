import Phaser from 'phaser';

// The game is laid out in a 960 x 540 "view", but drawn at RES times that size so the art
// stays sharp on big screens. Textures are painted RES times larger too (see art/paint.ts),
// and shown at 1 / RES scale. All other code can ignore this and think in view units.
export const VIEW = { w: 960, h: 540 } as const;
export const RES = 2;

/** Call first in every scene's create(): makes the camera work in view units. */
export function useView(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  // Zooming from the top-left corner keeps (0, 0) in the corner for HUD and menus.
  return scene.cameras.main.setOrigin(0, 0).setZoom(RES);
}
