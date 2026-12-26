import Phaser from 'phaser';
import { createBackgroundArt } from '../art/background';
import { createOniArt } from '../art/oni';
import { makeArt } from '../art/pixel';
import { createRoninArt } from '../art/ronin';
import { createPixelFont, FONT_VARIANTS } from '../ui/font';

// Draws all the art once, as textures (see src/art/ for most of it).
// Doing it here (not in GameScene) means restarting the level doesn't redraw them.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    for (const [color, size] of FONT_VARIANTS) createPixelFont(this, color, size);

    createBackgroundArt(this);
    createRoninArt(this);
    createOniArt(this);

    // Tileset (16 x 16 art pixels per tile): frame 0 = rock, frame 1 = wooden ledge.
    // Terrain always has a light top edge so you can see where to land.
    makeArt(this, 'tiles', 32, 16, (a) => {
      a.rect(0, 0, 16, 16, 'stone');
      a.rect(0, 0, 16, 1, 'stoneLight');
      for (const [x, y] of [[3, 5], [10, 8], [6, 12], [13, 3], [1, 10]]) a.dot(x, y, 'stoneLight');
      a.rect(16, 0, 16, 1, 'tan'); // ledge top
      a.rect(16, 1, 16, 3, 'wood');
      a.rect(18, 4, 2, 4, 'wood'); // brackets underneath
      a.rect(28, 4, 2, 4, 'wood');
    });

    // Checkpoint stone lantern, unlit and lit.
    for (const lit of [false, true]) {
      this.makeTexture(lit ? 'lantern_on' : 'lantern_off', 20, 36, (c) => {
        c.fillStyle = '#8b8d98';
        c.fillRect(0, 6, 20, 4); // roof
        c.fillRect(6, 0, 8, 6); // cap
        c.fillRect(3, 10, 14, 12); // light box
        c.fillRect(7, 22, 6, 10); // post
        c.fillRect(2, 32, 16, 4); // base
        c.fillStyle = lit ? '#ffcc55' : '#2b2d36';
        c.fillRect(6, 13, 8, 6); // window
      });
    }

    this.makeTexture('spark', 4, 4, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 4, 4);
    });
  }

  update(): void {
    // Textures are ready; move on to the start screen.
    this.scene.start('Menu');
  }

  private makeTexture(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
    const tex = this.textures.createCanvas(key, w, h)!;
    draw(tex.getContext());
    tex.refresh();
  }
}
