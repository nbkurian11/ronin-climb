import Phaser from 'phaser';
import { TILE } from '../levels/level1';
import { createPixelFont, FONT_VARIANTS } from '../ui/font';

// Draws all the placeholder art once, as textures, using the plain HTML canvas API.
// Doing it here (not in GameScene) means restarting the level doesn't redraw them.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    for (const [color, size] of FONT_VARIANTS) createPixelFont(this, color, size);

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

    // Sword slash: a white crescent, drawn facing right.
    this.makeTexture('slash', 56, 48, (c) => {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(6, 24, 40, -1.05, 1.05);
      c.stroke();
      c.globalAlpha = 0.5;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(2, 24, 34, -0.9, 0.9);
      c.stroke();
    });

    // Oni: red demon block with horns.
    this.makeTexture('oni', 28, 28, (c) => {
      c.fillStyle = '#b83232';
      c.fillRect(2, 6, 24, 22);
      c.fillStyle = '#f3ead3';
      c.beginPath();
      c.moveTo(3, 7); c.lineTo(7, 0); c.lineTo(10, 7);
      c.moveTo(18, 7); c.lineTo(21, 0); c.lineTo(25, 7);
      c.fill();
      c.fillStyle = '#ffd23f';
      c.fillRect(7, 12, 4, 4);
      c.fillRect(17, 12, 4, 4);
      c.fillStyle = '#3a0d0d';
      c.fillRect(8, 21, 12, 3);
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
    // Split the image into TILE-wide frames so tilemaps/sprites can pick one.
    if (key === 'tiles') {
      tex.add(0, 0, 0, 0, TILE, TILE);
      tex.add(1, 0, TILE, 0, TILE, TILE);
    }
  }
}
