import Phaser from 'phaser';
import { TILE } from '../levels/level1';

// Draws all the placeholder art once, as textures, using the plain HTML canvas API.
// Doing it here (not in GameScene) means restarting the level doesn't redraw them.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    // Tileset: frame 0 = rock, frame 1 = wooden ledge.
    this.makeTexture('tiles', TILE * 2, TILE, (c) => {
      c.fillStyle = '#3b3f52';
      c.fillRect(0, 0, TILE, TILE);
      c.fillStyle = '#525873';
      c.fillRect(0, 0, TILE, 4);
      c.fillStyle = '#2e3142';
      c.fillRect(6, 14, 8, 2);
      c.fillRect(18, 24, 9, 2);
      c.fillStyle = '#8a5a2b';
      c.fillRect(TILE, 0, TILE, 10);
      c.fillStyle = '#5e3c1c';
      c.fillRect(TILE, 8, TILE, 2);
      c.fillRect(TILE + 4, 10, 3, 8);
      c.fillRect(TILE + 25, 10, 3, 8);
    });

    // Ronin: straw hat + dark robe. Drawn facing right; flipX mirrors it.
    this.makeTexture('ronin', 28, 40, (c) => {
      c.fillStyle = '#2b3a67';
      c.fillRect(7, 12, 14, 28);
      c.fillStyle = '#e8e4d8';
      c.fillRect(7, 24, 14, 3); // sash
      c.fillStyle = '#f0c9a0';
      c.fillRect(9, 11, 10, 5); // face
      c.fillStyle = '#111';
      c.fillRect(16, 12, 2, 2); // eye shows facing
      c.fillStyle = '#d8b878';
      c.beginPath();
      c.moveTo(0, 12);
      c.lineTo(28, 12);
      c.lineTo(14, 1);
      c.closePath();
      c.fill(); // hat
      c.fillStyle = '#6b4a2a';
      c.fillRect(2, 26, 6, 3); // sword hilt at the hip
    });
  }

  update(): void {
    // Textures are ready; move on. (Stage 3 will send this to the menu instead.)
    this.scene.start('Game');
  }

  private makeTexture(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
    const tex = this.textures.createCanvas(key, w, h)!;
    draw(tex.getContext());
    tex.refresh();
    // Split the image into TILE-wide frames so tilemaps/sprites can pick one.
    if (key === 'tiles') {
      tex.add(0, 0, 0, 0, TILE, TILE);
      tex.add(1, 0, TILE, 0, TILE, TILE);
    }
  }
}
