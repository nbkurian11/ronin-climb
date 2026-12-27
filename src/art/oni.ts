import Phaser from 'phaser';
import { TUNING } from '../config/tuning';
import { css } from '../config/palette';
import { glow, joint, limb, paint, polygon, shape, vertical, type Ctx, type Pt } from './paint';

// The oni: a hunched red demon with a wild mane, a tiger-skin cloth and a spiked club.
// It's a puppet like the ronin (see ronin.ts). Red means danger.
export const ONI_SIZE = 60; // picture size; the ground is 14 below the middle
/** The hitbox inside the picture: 22 x 22, centred, standing on the ground. */
export const ONI_BODY = { x: 19, y: 22, w: 22, h: 22 };
const GROUND = ONI_BODY.y + ONI_BODY.h;

const TAU = Math.PI * 2;
const FRAMES = 14;
const STRIDE = 8; // how far each foot reaches in front and behind
// In one cycle a planted foot slides back 2 strides, during half the time. Playing the walk
// at this speed makes that match the ground going by, so the feet never seem to skate.
const CYCLES_PER_SECOND = TUNING.oniSpeed / (STRIDE * 4);

/** One foot of the walk: back along the ground, then lifted and swung forward. */
const step = (phase: number): Pt => [STRIDE * Math.cos(phase), -4.5 * Math.max(0, -Math.sin(phase))];

function drawOni(c: Ctx, t: number, hurt = false): void {
  c.translate(ONI_SIZE / 2, GROUND);
  const phase = t * TAU;
  const sway = Math.sin(phase); // once per cycle: arms and shoulders
  const dip = hurt ? 0 : 0.8 * Math.cos(phase * 2); // twice per cycle: each footfall
  const near: Pt = hurt ? [7, -3] : step(phase);
  const far: Pt = hurt ? [-5, -1] : step(phase + Math.PI);
  const hip: Pt = [-1, -9 + dip];
  const chest: Pt = [1 + sway * 0.4, -17 + dip];

  // Club resting on the far shoulder. It lags a little behind the step, so it feels heavy.
  c.save();
  c.translate(chest[0] - 3, chest[1] - 1);
  c.rotate((hurt ? -0.5 : 0) + 0.09 * Math.sin(phase * 2 - 0.9));
  polygon(c, [[3, 4], [1.6, 5.4], [-15, -9], [-11, -14.5]]);
  shape(c, vertical(c, -14, 5, [[0, css('stoneLight')], [0.5, css('stone')], [1, css('woodDark')]]));
  for (const [x, y] of [[-11.6, -10.6], [-8.4, -9.4], [-8.2, -6], [-5, -5.2]]) {
    c.fillStyle = css('snow');
    c.beginPath();
    c.arc(x, y, 0.95, 0, TAU);
    c.fill();
  }
  c.restore();

  const leg = (foot: Pt, hipX: number, front: boolean) => {
    const from: Pt = [hip[0] + hipX, hip[1]];
    const ankle: Pt = [foot[0], foot[1] - 2.6];
    limb(c, [from, joint(from, ankle, 5, 1), ankle], 5.6, front ? 'red' : 'blood');
    limb(c, [[foot[0] - 1, foot[1] - 1.5], [foot[0] + 3.4, foot[1] - 1.5]], 3, front ? 'red' : 'blood');
  };
  leg(far, -2, false);

  // Mane behind the head and down the back
  const hair = css('snow');
  const tuft = 0.8 * Math.sin(phase * 2 - 0.6);
  polygon(c, [
    [9, chest[1] - 10], [1, chest[1] - 12.5], [-5, chest[1] - 12 + tuft], [-4.5, chest[1] - 8],
    [-11, chest[1] - 7 + tuft], [-8.5, chest[1] - 3], [-13.5, chest[1] + 1 + tuft], [-8, chest[1] + 3], [2, chest[1] + 4],
  ]);
  shape(c, hair);

  // Broad, hunched body: big shoulders, narrow hips
  c.beginPath();
  c.moveTo(hip[0] - 6, hip[1] + 1);
  c.bezierCurveTo(-12, hip[1] - 5, chest[0] - 12, chest[1] - 7, chest[0] - 2, chest[1] - 7.5);
  c.bezierCurveTo(chest[0] + 9, chest[1] - 7.5, chest[0] + 11.5, chest[1] + 1, hip[0] + 8, hip[1] + 1);
  c.closePath();
  const skin = c.createRadialGradient(chest[0] + 3, chest[1] - 3, 1, chest[0], chest[1] + 2, 14);
  skin.addColorStop(0, css('sunsetGlow'));
  skin.addColorStop(0.35, css('red'));
  skin.addColorStop(1, css('blood'));
  shape(c, skin);
  c.strokeStyle = css('blood', 0.75); // chest and belly muscles
  c.lineWidth = 0.9;
  c.beginPath();
  c.arc(chest[0] + 4, chest[1] - 1, 4.2, 0.35, 2.5);
  c.moveTo(chest[0] + 1, chest[1] + 5.4);
  c.lineTo(chest[0] + 6.5, chest[1] + 5);
  c.stroke();

  leg(near, 3, true);

  // Tiger-skin cloth, swinging with the hips
  polygon(c, [
    [hip[0] - 6.6, hip[1] - 2.4], [hip[0] + 8.2, hip[1] - 2.4], [hip[0] + 8 + sway, hip[1] + 3.4], [hip[0] + 4 + sway, hip[1] + 2.4],
    [hip[0] + 1 + sway, hip[1] + 5], [hip[0] - 3 + sway, hip[1] + 2.4], [hip[0] - 6.8 + sway, hip[1] + 3.6],
  ]);
  shape(c, css('gold'));
  c.strokeStyle = css('ink', 0.8);
  c.lineWidth = 1.1;
  c.beginPath();
  for (const x of [-4.4, -0.8, 2.8, 6.2]) {
    c.moveTo(hip[0] + x, hip[1] - 1.8);
    c.lineTo(hip[0] + x + 0.8 + sway * 0.5, hip[1] + 1);
  }
  c.stroke();

  drawHead(c, [chest[0] + 6, chest[1] - 6.5 + dip * 0.4], hurt);

  // Near arm: long and heavy, swinging against the near leg
  const shoulder: Pt = [chest[0] - 1.5, chest[1] - 2];
  const fist: Pt = hurt ? [shoulder[0] - 9, shoulder[1] - 5] : [shoulder[0] + 2 - 6.5 * Math.cos(phase), shoulder[1] + 11 - Math.abs(Math.cos(phase)) * 2];
  limb(c, [shoulder, joint(shoulder, fist, 6.6, -1), fist], 5, 'red');
  limb(c, [[fist[0] - 0.4, fist[1] - 1.6], [fist[0] + 0.6, fist[1] - 1]], 2.2, 'gold'); // bracelet
  c.beginPath();
  c.arc(fist[0] + 0.4, fist[1] + 1, 3, 0, TAU);
  shape(c, css('red'));
}

function drawHead(c: Ctx, [x, y]: Pt, hurt: boolean): void {
  c.save();
  c.translate(x, y);
  c.rotate(hurt ? -0.4 : 0.06);
  for (const [hx, out] of [[-3, -1], [3.6, 1]]) {
    c.beginPath(); // thick horns that sweep outward, then up
    c.moveTo(hx - out * 1.8, -5);
    c.quadraticCurveTo(hx + out * 3.4, -5.4, hx + out * 3.8, -12);
    c.quadraticCurveTo(hx + out * 7.2, -5.5, hx + out * 1.6, -2.4);
    c.closePath();
    shape(c, vertical(c, -12, -3, [[0, css('white')], [0.4, css('gold')], [1, css('wood')]]));
  }
  c.beginPath(); // a wide jaw that juts forward
  c.moveTo(-6, -2);
  c.bezierCurveTo(-6, -8, 6, -8.4, 7, -2.6);
  c.bezierCurveTo(9, 0.5, 8.6, 5.6, 3.6, 6);
  c.bezierCurveTo(-2, 6.6, -6, 4, -6, -2);
  c.closePath();
  shape(c, vertical(c, -7, 6, [[0, css('sunsetGlow')], [0.35, css('red')], [1, css('blood')]]));
  polygon(c, [[-6.4, 0], [-5.8, -6], [-1, -7.6], [4.6, -7], [1.4, -5], [-2, -4.6], [-3.6, -0.6]]); // fringe
  c.fillStyle = css('snow');
  c.fill();

  if (hurt) {
    c.strokeStyle = css('ink'); // eyes squeezed shut
    c.lineWidth = 1.2;
    c.beginPath();
    for (const ex of [0, 4.6]) {
      c.moveTo(ex, -2.8);
      c.lineTo(ex + 1.8, -1.6);
      c.lineTo(ex, -0.6);
    }
    c.stroke();
  } else {
    for (const ex of [0.4, 5.2]) {
      glow(c, ex, -1.6, 4.2, css('gold', 0.7), css('gold', 0));
      polygon(c, [[ex - 1.8, -2.8], [ex + 1.7, -1.8], [ex + 1.2, -0.4], [ex - 1.2, -0.6]]); // angry slanted eyes
      c.fillStyle = css('moon');
      c.fill();
      c.fillStyle = css('ink');
      c.fillRect(ex + 0.1, -1.9, 1, 1.3);
    }
  }
  c.beginPath(); // mouth, with tusks pointing up
  c.moveTo(-0.6, 2.2);
  c.quadraticCurveTo(4, 1.2, 7.4, 2);
  c.quadraticCurveTo(6.4, 4.9, 3, 4.8);
  c.quadraticCurveTo(0, 4.6, -0.6, 2.2);
  c.fillStyle = css('ink');
  c.fill();
  c.fillStyle = css('white');
  for (const tx of [0.9, 6]) {
    polygon(c, [[tx - 0.9, 4], [tx, 0.2], [tx + 0.9, 4]]);
    c.fill();
  }
  c.restore();
}

export function createOniArt(scene: Phaser.Scene): void {
  const frames = Array.from({ length: FRAMES }, (_, i) => {
    paint(scene, `oni-${i}`, ONI_SIZE, ONI_SIZE, (c) => drawOni(c, i / FRAMES));
    return { key: `oni-${i}` };
  });
  scene.anims.create({ key: 'oni-walk', frames, frameRate: FRAMES * CYCLES_PER_SECOND, repeat: -1 });
  paint(scene, 'oni-hurt', ONI_SIZE, ONI_SIZE, (c) => drawOni(c, 0, true));
  scene.anims.create({ key: 'oni-hurt', frames: [{ key: 'oni-hurt' }] });
}
