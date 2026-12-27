import Phaser from 'phaser';
import { css } from '../config/palette';
import { glow, paint, polygon, vertical, type Ctx, type Pt } from './paint';

// Checkpoint lanterns, the shrine gate, and the small bits used by particle effects.

function stone(c: Ctx, points: Pt[]): void {
  polygon(c, points);
  c.strokeStyle = css('ink', 0.8);
  c.lineWidth = 1;
  c.stroke();
  const g = c.createLinearGradient(3, 0, 17, 0);
  g.addColorStop(0, css('snow'));
  g.addColorStop(0.4, css('stoneLight'));
  g.addColorStop(1, css('stone'));
  c.fillStyle = g;
  c.fill();
}

export function createPropArt(scene: Phaser.Scene): void {
  // 20 x 36, the same as the area that lights it
  for (const lit of [false, true])
    paint(scene, lit ? 'lantern_on' : 'lantern_off', 20, 36, (c) => {
      stone(c, [[2.5, 35.3], [4, 32], [16, 32], [17.5, 35.3]]); // base
      stone(c, [[7.5, 32], [8.3, 22], [11.7, 22], [12.5, 32]]); // post
      stone(c, [[4, 22], [3.5, 20], [16.5, 20], [16, 22]]);
      stone(c, [[5, 20], [5, 11], [15, 11], [15, 20]]); // light box
      c.fillStyle = lit ? vertical(c, 12, 19, [[0, css('white')], [1, css('window')]]) : css('ink');
      c.fillRect(7, 12.7, 6, 6);
      stone(c, [[0.8, 11.5], [3, 8.8], [8, 5.5], [12, 5.5], [17, 8.8], [19.2, 11.5]]); // roof
      stone(c, [[8.5, 5.5], [8, 3], [10, 0.8], [12, 3], [11.5, 5.5]]);
    });
  paint(scene, 'glow', 120, 120, (c) => glow(c, 60, 60, 60, css('window', 0.6), css('window', 0)));

  paint(scene, 'halo', 260, 260, (c) => glow(c, 130, 130, 130, css('white', 0.85), css('sun', 0))); // light behind the gate

  // The torii gate: the goal, so it's the brightest thing at the top. Its feet are at the bottom of the picture, in the middle.
  paint(scene, 'torii', 112, 104, (c) => {
    const bright = (y0: number, y1: number) => vertical(c, y0, y1, [[0, css('white')], [0.45, css('sun')], [1, css('gold')]]);
    c.strokeStyle = css('ink', 0.8);
    c.lineWidth = 1.2;
    const part = (points: Pt[], fill: string | CanvasGradient) => {
      polygon(c, points);
      c.stroke();
      c.fillStyle = fill;
      c.fill();
    };
    for (const side of [-1, 1]) {
      const x = 56 + side * 30;
      const post = c.createLinearGradient(x - 5, 0, x + 5, 0);
      post.addColorStop(0, css('white'));
      post.addColorStop(0.5, css('sun'));
      post.addColorStop(1, css('gold'));
      part([[x - 4 - side * 2, 18], [x + 4 - side * 2, 18], [x + 5, 104], [x - 5, 104]], post);
      part([[x - 6.5, 96], [x + 6.5, 96], [x + 6.5, 104], [x - 6.5, 104]], css('ink'));
    }
    part([[17, 32], [95, 32], [95, 39], [17, 39]], bright(32, 39)); // lower beam
    part([[52, 19], [60, 19], [60, 33], [52, 33]], css('gold')); // plaque
    c.beginPath(); // the big curved top beam
    c.moveTo(3, 7);
    c.quadraticCurveTo(56, 17, 109, 7);
    c.lineTo(106, 18);
    c.quadraticCurveTo(56, 25, 6, 18);
    c.closePath();
    c.stroke();
    c.fillStyle = bright(8, 22);
    c.fill();
    c.beginPath();
    c.moveTo(1, 3);
    c.quadraticCurveTo(56, 14, 111, 3);
    c.lineTo(109, 9);
    c.quadraticCurveTo(56, 19, 3, 9);
    c.closePath();
    c.fillStyle = css('ink');
    c.fill();
    c.strokeStyle = css('gold');
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(2, 3.6);
    c.quadraticCurveTo(56, 14.4, 110, 3.6);
    c.stroke();
  });

  // A falling leaf, painted white so each one can be given its own colour.
  paint(scene, 'leaf', 12, 8, (c) => {
    c.beginPath();
    c.moveTo(0.5, 4);
    c.quadraticCurveTo(5, -1.5, 11.5, 4);
    c.quadraticCurveTo(5, 9.5, 0.5, 4);
    c.fillStyle = css('white');
    c.fill();
  });

  paint(scene, 'spark', 8, 8, (c) => glow(c, 4, 4, 4, css('white'), css('white', 0)));
  paint(scene, 'tiles', 32, 16, () => {}); // blank: collisions need a tileset, but nothing draws it
}
