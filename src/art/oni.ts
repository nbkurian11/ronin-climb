import Phaser from 'phaser';
import { css } from '../config/palette';
import { glow, paint, polygon, vertical, type Ctx } from './paint';

// The oni: a round red demon with horns, fangs and a tiger-skin cloth. Red means danger.
export const ONI_SIZE = 44; // picture size; the ground is 14 below the middle
/** The hitbox inside the picture: 22 x 22, centred, standing on the ground. */
export const ONI_BODY = { x: 11, y: 14, w: 22, h: 22 };
const FRAMES = 10;
const TAU = Math.PI * 2;

function drawOni(c: Ctx, t: number): void {
  const step = Math.sin(t * TAU);
  const bounce = Math.abs(Math.cos(t * TAU)) * 1.4;
  c.translate(ONI_SIZE / 2, 36);
  c.strokeStyle = css('ink', 0.9);
  c.lineWidth = 1.3;
  const blob = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    c.stroke();
    c.fillStyle = fill;
    c.fill();
  };

  blob(-5 + step * 3, -2.4 - Math.max(0, step) * 2, 4, 2.6, css('blood')); // feet
  blob(5 - step * 3, -2.4 - Math.max(0, -step) * 2, 4, 2.6, css('blood'));
  c.translate(0, -bounce);
  blob(-11.5, -11 + step * 2, 3, 4.2, css('blood')); // arms swing against the feet

  for (const side of [-1, 1]) {
    polygon(c, [[side * 3.5, -22], [side * 10, -31], [side * 9.5, -19]]); // horns
    c.stroke();
    c.fillStyle = vertical(c, -31, -20, [[0, css('white')], [1, css('straw')]]);
    c.fill();
  }

  const skin = c.createRadialGradient(-4, -19, 1, 0, -13, 15);
  skin.addColorStop(0, '#ff8069');
  skin.addColorStop(0.45, css('red'));
  skin.addColorStop(1, css('blood'));
  blob(0, -13.5, 12, 11.5, skin);

  c.save(); // tiger-skin cloth, clipped to the body
  c.beginPath();
  c.ellipse(0, -13.5, 11.4, 10.9, 0, 0, TAU);
  c.clip();
  c.fillStyle = css('gold');
  c.fillRect(-13, -7.5, 26, 8);
  c.strokeStyle = css('ink', 0.8);
  c.lineWidth = 1.4;
  for (let x = -10; x <= 10; x += 4) {
    c.beginPath();
    c.moveTo(x, -7.5);
    c.lineTo(x + 1.5, -4.5);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = css('ink', 0.9);
  c.lineWidth = 1.3;
  blob(11.5, -11 - step * 2, 3, 4.2, css('red'));

  // Face, looking right
  for (const x of [-2.5, 6]) {
    glow(c, x, -16.5, 5, css('gold', 0.6), css('gold', 0));
    c.fillStyle = css('moon');
    c.beginPath();
    c.ellipse(x, -16.3, 2.3, 2, 0, 0, TAU);
    c.fill();
    c.fillStyle = css('ink');
    c.beginPath();
    c.arc(x + 0.7, -16.1, 1, 0, TAU);
    c.fill();
  }
  c.lineWidth = 1.8;
  c.beginPath(); // angry brows
  c.moveTo(-6, -20.5);
  c.lineTo(0, -18.4);
  c.moveTo(9.5, -20.5);
  c.lineTo(4, -18.4);
  c.stroke();
  c.fillStyle = css('ink');
  c.beginPath();
  c.ellipse(2, -10.8, 5, 2.1, 0, 0, TAU);
  c.fill();
  c.fillStyle = css('white');
  for (const x of [-1.4, 5.2]) {
    polygon(c, [[x - 1, -9.6], [x, -13], [x + 1, -9.6]]);
    c.fill();
  }
}

export function createOniArt(scene: Phaser.Scene): void {
  const frames = Array.from({ length: FRAMES }, (_, i) => {
    paint(scene, `oni-${i}`, ONI_SIZE, ONI_SIZE, (c) => drawOni(c, i / FRAMES));
    return { key: `oni-${i}` };
  });
  scene.anims.create({ key: 'oni-walk', frames, frameRate: 14, repeat: -1 });
}
