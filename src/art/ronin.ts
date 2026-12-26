import Phaser from 'phaser';
import { css, type ColorName } from '../config/palette';
import { paint, polygon, vertical, type Ctx, type Pt } from './paint';

/**
 * Everything the ronin can be doing. The player, the ghost and the online rival all
 * draw themselves from a pose name, so a recording only has to store the name.
 */
export const POSES = ['idle', 'run', 'jump', 'fall', 'land', 'slash', 'dead'] as const;
export type Pose = (typeof POSES)[number];

/** Show a pose. Calling it every frame is fine: an animation already playing carries on. */
export function playPose(sprite: Phaser.GameObjects.Sprite, pose: Pose, speed = 1): void {
  sprite.anims.play(`ronin-${pose}`, true);
  sprite.anims.timeScale = speed;
}

// ---------------------------------------------------------------------------
// The ronin is a small puppet. A Rig says where the feet and sword hand are and how the
// body leans; drawRonin() works out knees and elbows and paints him facing right.
// Each animation below is a function from time (0..1 through the animation) to a Rig.
//
// Every frame is the same size with the feet on the same line, so the picture can never
// change the hitbox. Rig coordinates start between the feet: x forward, y down (up is negative).
// ---------------------------------------------------------------------------
export const RONIN_W = 88;
export const RONIN_H = 60;
/** The hitbox inside the picture: 14 x 36, centred, standing on the ground line. */
export const RONIN_BODY = { x: 37, y: 14, w: 14, h: 36 };
const GROUND = RONIN_BODY.y + RONIN_BODY.h;

interface Rig {
  lean: number; // body tilt in radians, positive = forward
  dip: number; // how far the hips drop
  near: Pt; // feet
  far: Pt;
  hand: Pt; // sword hand
  blade: number; // blade angle in radians: 0 = forward, negative = up
  wind: number; // where the scarf is in its wave, in radians
  lift: number; // scarf rises (negative) or hangs (positive), per link
  hat: boolean;
  topple: number; // whole body rotation, for falling over
}

const REST: Rig = {
  lean: 0.05, dip: 0, near: [4, 0], far: [-4, 0], hand: [8, -17], blade: -0.95, wind: 0, lift: 0.5, hat: true, topple: 0,
};
const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** One foot of the run cycle: slides back along the ground, then swings forward through the air. */
const stride = (phase: number): Pt => [11 * Math.cos(phase), -8 * Math.max(0, -Math.sin(phase))];

const ANIMATIONS: Record<Pose, { frames: number; fps: number; loop: boolean; rig: (t: number) => Partial<Rig> }> = {
  idle: {
    frames: 16, fps: 10, loop: true,
    rig: (t) => ({ dip: 0.6 + 0.6 * Math.sin(t * TAU), hand: [8, -16.6 + 0.7 * Math.sin(t * TAU)], wind: t * TAU }),
  },
  run: {
    frames: 12, fps: 30, loop: true,
    rig: (t) => ({
      lean: 0.3, dip: 1.6 + 1.1 * Math.cos(t * 2 * TAU),
      near: stride(t * TAU), far: stride(t * TAU + Math.PI),
      hand: [-4 + 2 * Math.sin(t * TAU), -15], blade: Math.PI + 0.28, wind: -t * 2 * TAU, lift: -0.25,
    }),
  },
  jump: {
    frames: 6, fps: 14, loop: true,
    rig: (t) => ({ lean: 0.16, near: [6, -8], far: [-6, -2], hand: [7, -20], blade: -1.2, wind: -t * TAU, lift: 1.1 }),
  },
  fall: {
    frames: 6, fps: 16, loop: true,
    rig: (t) => ({ lean: -0.05, near: [7, -3], far: [-7, -5], hand: [9, -22], blade: -0.7, wind: -t * TAU, lift: -1.3 }),
  },
  land: {
    frames: 4, fps: 30, loop: false,
    rig: (t) => ({ lean: 0.35, dip: lerp(7, 3, t), near: [7, 0], far: [-7, 0], hand: [9, -11], blade: -0.4, lift: -0.8 }),
  },
  slash: {
    frames: 8, fps: 44, loop: false,
    rig: (t) => {
      const angle = lerp(-2.3, 0.75, easeOut(t)); // from over the shoulder down to the front
      return {
        lean: lerp(-0.1, 0.32, easeOut(t)), dip: 2, near: [9, 0], far: [-8, 0],
        hand: [9 * Math.cos(angle * 0.5) + 1, -19 + 8 * Math.sin(angle * 0.7)], blade: angle, wind: t * 3, lift: -0.4,
      };
    },
  },
  dead: {
    frames: 8, fps: 20, loop: false,
    rig: (t) => ({
      lean: -0.15, dip: 3 * Math.sin(t * Math.PI), near: [5, 0], far: [-2, 0],
      hand: [10, -12], blade: lerp(-0.5, 0.5, t), lift: -0.6, hat: false, topple: -1.45 * t * t,
    }),
  },
};

/** The middle joint of a two-part limb, bending toward `side` (1 = forward, -1 = back). */
function joint([ax, ay]: Pt, [bx, by]: Pt, length: number, side: number): Pt {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const out = Math.sqrt(Math.max(0, length * length - (d * d) / 4)) * side;
  return [(ax + bx) / 2 + (dy / d) * out, (ay + by) / 2 - (dx / d) * out];
}

const OUTLINE = css('ink', 0.9);

/** Fill the current path with a thin dark outline, which keeps him readable on any sky. */
function shape(c: Ctx, fill: string | CanvasGradient): void {
  c.lineWidth = 1.3;
  c.strokeStyle = OUTLINE;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
}

function limb(c: Ctx, points: Pt[], width: number, color: ColorName): void {
  for (const [w, stroke] of [[width + 1.3, OUTLINE], [width, css(color)]] as const) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineWidth = w;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function drawRonin(c: Ctx, r: Rig): void {
  c.translate(RONIN_W / 2, GROUND);
  c.rotate(r.topple);
  const hip: Pt = [0, -15 + r.dip];
  const along = (d: number, side = 0): Pt => [
    hip[0] + Math.sin(r.lean) * d + Math.cos(r.lean) * side,
    hip[1] - Math.cos(r.lean) * d + Math.sin(r.lean) * side,
  ];
  const neck = along(13);
  const shoulder = along(10, 0.5);

  // Scarf: a tapering ribbon that ripples backwards from the neck.
  const upper: Pt[] = [];
  const lower: Pt[] = [];
  for (let i = 0; i <= 8; i++) {
    const x = neck[0] - i * 2.7;
    const y = neck[1] + 1 + i * r.lift + Math.sin(r.wind + i * 0.85) * i * 0.32;
    const half = 2 - i * 0.12;
    upper.push([x, y - half]);
    lower.unshift([x, y + half]);
  }
  polygon(c, [...upper, ...lower]);
  const ribbon = c.createLinearGradient(neck[0], 0, neck[0] - 22, 0);
  ribbon.addColorStop(0, css('scarf'));
  ribbon.addColorStop(1, css('scarfDark'));
  shape(c, ribbon);

  // Legs in wide hakama trousers. The far one is darker, so you can tell them apart.
  const leg = ([fx, fy]: Pt, hipX: number, color: ColorName) => {
    const from: Pt = [hip[0] + hipX, hip[1]];
    const ankle: Pt = [fx, fy - 2.4];
    limb(c, [[fx - 1.2, fy - 0.9], [fx + 2.8, fy - 0.9]], 1.7, 'wood'); // sandal
    limb(c, [from, joint(from, ankle, 6.9, 1), ankle], 5.4, color);
  };
  leg(r.far, -1.2, 'robeDark');
  leg(r.near, 1.2, 'robe');

  // Far arm, held in front of the chest.
  const farHand: Pt = [shoulder[0] + 4, shoulder[1] + 6];
  limb(c, [shoulder, joint(shoulder, farHand, 5, -1), farHand], 3.2, 'stoneLight');

  // Robe, with crossed lapels and a sash.
  polygon(c, [along(-1, -4.6), along(12, -4.4), along(13.5, 0), along(12, 4.4), along(-1, 4.8)]);
  shape(c, vertical(c, neck[1], hip[1], [[0, css('white')], [0.55, css('moon')], [1, css('stoneLight')]]));
  c.strokeStyle = css('robeDark');
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(...along(13, -2.5));
  c.lineTo(...along(4, 3));
  c.moveTo(...along(13, 3));
  c.lineTo(...along(8, 0.4));
  c.stroke();
  limb(c, [along(1.2, -3.8), along(1.2, 4)], 2.2, 'gold');

  // Head, then the wide straw hat.
  const head = along(16.6, 0.8);
  c.beginPath();
  c.arc(head[0], head[1], 3.9, 0, TAU);
  shape(c, css('skin'));
  c.fillStyle = css('ink');
  c.beginPath();
  c.arc(head[0], head[1] - 0.5, 4, Math.PI * 0.95, TAU * 1.02); // hair
  c.fill();
  c.fillRect(head[0] + 1.6, head[1] + 0.3, 1.2, 1.3); // eye
  if (r.hat) {
    c.save();
    c.translate(...along(18.4, 0.4));
    c.rotate(r.lean * 0.7);
    drawHat(c);
    c.restore();
  } else {
    limb(c, [[head[0] - 2, head[1] - 4], [head[0] - 3.6, head[1] - 6]], 2, 'ink'); // topknot
  }

  // Sword, then the arm holding it.
  const hand: Pt = [r.hand[0], r.hand[1] + r.dip];
  c.save();
  c.translate(...hand);
  c.rotate(r.blade);
  limb(c, [[-5, 0], [1.5, 0]], 1.7, 'woodDark');
  c.beginPath(); // a slightly curved blade with a pointed tip
  c.moveTo(2, -1);
  c.quadraticCurveTo(14, -1.6, 24, -3.4);
  c.quadraticCurveTo(15, 1.4, 2, 1.1);
  c.closePath();
  c.lineWidth = 0.8;
  const steel = c.createLinearGradient(0, -2, 0, 1.4);
  steel.addColorStop(0, css('white'));
  steel.addColorStop(1, css('stoneLight'));
  shape(c, steel);
  limb(c, [[2, -2], [2, 2]], 1.3, 'gold'); // guard
  c.restore();
  limb(c, [shoulder, joint(shoulder, hand, 5.4, -1), hand], 3.6, 'moon');
  c.beginPath();
  c.arc(hand[0], hand[1], 1.7, 0, TAU);
  shape(c, css('skin'));
}

/** The hat, with the middle of its brim at (0, 0). */
function drawHat(c: Ctx): void {
  c.beginPath();
  c.moveTo(-12.5, 1);
  c.quadraticCurveTo(-5, -3, -1, -6.6);
  c.quadraticCurveTo(0, -7.2, 1, -6.6);
  c.quadraticCurveTo(5, -3, 12.5, 1);
  c.quadraticCurveTo(0, 4, -12.5, 1);
  c.closePath();
  shape(c, vertical(c, -7, 3, [[0, css('moon')], [0.35, css('gold')], [1, css('straw')]]));
  c.strokeStyle = css('wood', 0.45); // straw lines
  c.lineWidth = 0.5;
  for (const x of [-8, -4, 0, 4, 8]) {
    c.beginPath();
    c.moveTo(x * 0.12, -6);
    c.lineTo(x, 1.8 - Math.abs(x) * 0.06);
    c.stroke();
  }
}

export function createRoninArt(scene: Phaser.Scene): void {
  for (const pose of POSES) {
    const { frames, fps, loop, rig } = ANIMATIONS[pose];
    const keys = Array.from({ length: frames }, (_, i) => {
      const key = `ronin-${pose}-${i}`;
      const t = loop ? i / frames : i / (frames - 1); // a loop's last frame leads back to its first
      paint(scene, key, RONIN_W, RONIN_H, (c) => drawRonin(c, { ...REST, ...rig(t) }));
      return { key };
    });
    scene.anims.create({ key: `ronin-${pose}`, frames: keys, frameRate: fps, repeat: loop ? -1 : 0 });
  }

  // The hat on its own: it flies off when he dies.
  paint(scene, 'ronin-hat', 28, 14, (c) => {
    c.translate(14, 9);
    drawHat(c);
  });

  // Sword slash: a crescent of light, thick in the middle, with a soft glow behind it.
  paint(scene, 'slash', 56, 56, (c) => {
    const crescent = (grow: number) => {
      c.beginPath();
      c.arc(0, 28, 50 + grow, -0.55, 0.55);
      c.quadraticCurveTo(40 - grow, 28, 50 * Math.cos(0.55), 28 - 50 * Math.sin(0.55));
      c.closePath();
    };
    c.filter = 'blur(3px)';
    crescent(1);
    c.fillStyle = css('water', 0.7);
    c.fill();
    c.filter = 'none';
    crescent(0);
    const shine = c.createLinearGradient(38, 0, 51, 0);
    shine.addColorStop(0, css('water', 0.1));
    shine.addColorStop(1, css('white', 0.95));
    c.fillStyle = shine;
    c.fill();
  });
}
