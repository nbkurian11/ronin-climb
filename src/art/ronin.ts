import Phaser from 'phaser';
import { makeArt } from './pixel';

// The ronin: 25 x 20 art pixels (50 x 40 on screen), facing right.
// The width is ODD on purpose: the sprite's centre is then the middle of column 12,
// and the body (hakama, columns 9-15 = 7 art px = 14 screen px) is centred on it.
// With an even width the centre falls between two columns and an odd-width body
// can't be centred, so the hitbox would sit 1 art pixel off and flip unevenly.
// Columns 16+ are the arm and katana: outside the hitbox, so the sword never counts.
//   g gold hat   t hat brim   k ink   m moon (robe, blade)   s stoneLight (hakama, blade edge)
//   w wood (hilt, sandals)
export const RONIN_W = 25;
export const RONIN_H = 20;

const RONIN = [
  '............gg...........',
  '..........gggggg........m',
  '........gggggggggg.....ms',
  '......tttttttttttttt..ms.',
  '..........kkkkmk.....ms..',
  '..........mmmmmm....ms...',
  '..........smmmmmm..ms....',
  '..........smmmmmmmg......',
  '..........smmmmmww.......',
  '..........kkkkkkw........',
  '..........ssssss.........',
  '..........ssssss.........',
  '.........sssssss.........',
  '.........sssssss.........',
  '.........sssssss.........',
  '.........sss.sss.........',
  '..........ss..ss.........',
  '..........ss..ss.........',
  '..........ss..ss.........',
  '.........www..www........',
];

const KEY = { g: 'gold', t: 'tan', k: 'ink', m: 'moon', s: 'stoneLight', S: 'stone', w: 'wood' } as const;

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
// FRAMES. The upper body (hat to hakama, rows 0-14) is reused from the idle picture.
// Each frame only says how far the body dips, where the feet are and where the blade points.
// Every frame is the same 25x20 size, so the hitbox (offset 18, 14x36) never moves.
// The near leg uses stoneLight and the far leg stone, so you can tell them apart.
// ---------------------------------------------------------------------------
type Spot = [x: number, y: number];
interface Frame {
  bob: number; // how many pixels the upper body dips
  near: Spot; // feet (left pixel of the sandal)
  far: Spot;
  blade?: Spot; // blade tip; leave out to keep the resting katana
}

const FRAMES: Partial<Record<Pose, { fps: number; loop?: boolean; frames: Frame[] }>> = {
  run: {
    fps: 12,
    loop: true,
    frames: [
      { bob: 1, near: [15, 19], far: [7, 19] }, // contact: near leg forward
      { bob: 0, near: [12, 19], far: [8, 17] }, // passing: far foot kicked up behind
      { bob: 1, near: [7, 19], far: [15, 19] }, // legs swapped
      { bob: 0, near: [8, 17], far: [12, 19] },
    ],
  },
  jump: { fps: 1, frames: [{ bob: 0, near: [14, 17], far: [8, 18] }] }, // front knee up
  fall: { fps: 1, frames: [{ bob: 0, near: [15, 18], far: [7, 18] }] }, // legs apart
  land: { fps: 1, frames: [{ bob: 3, near: [14, 19], far: [8, 19] }] }, // crouch
  slash: {
    fps: 17,
    frames: [
      { bob: 0, near: [15, 19], far: [7, 19], blade: [17, 0] }, // blade up
      { bob: 1, near: [15, 19], far: [7, 19], blade: [24, 8] }, // straight ahead
      { bob: 1, near: [15, 19], far: [7, 19], blade: [22, 16] }, // follow through
    ],
  },
};
const NEAR_HIP = 13; // x of the near leg's hip (the side facing forward)
const FAR_HIP = 10;
const BODY_ROWS = 15; // rows 0-14 are the upper body
const HAND: Spot = [16, 9]; // where the blade starts
const FIRST_BLADE_COL = 17; // in the resting picture, the katana starts here

const emptyGrid = () => Array.from({ length: RONIN_H }, () => Array<string>(RONIN_W).fill('.'));
const toRows = (grid: string[][]) => grid.map((r) => r.join(''));

function drawFrame({ bob, near, far, blade }: Frame): string[] {
  const grid = emptyGrid();
  const put = (x: number, y: number, ch: string) => {
    if (y >= 0 && y < RONIN_H && x >= 0 && x < RONIN_W) grid[y][x] = ch;
  };
  const line = ([x0, y0]: Spot, [x1, y1]: Spot, plot: (x: number, y: number) => void) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++)
      plot(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps));
  };

  RONIN.slice(0, BODY_ROWS).forEach((row, y) =>
    [...row].forEach((ch, x) => {
      // The hat reaches these columns too, but it's never moon or stoneLight. Row 7 is the sword guard.
      const isBlade = x >= FIRST_BLADE_COL && (ch === 'm' || ch === 's' || y === 7);
      if (ch !== '.' && !(blade && isBlade)) put(x, y + bob, ch);
    }),
  );

  const leg = (hipX: number, foot: Spot, color: string) => {
    line([hipX, BODY_ROWS + bob], foot, (x, y) => {
      put(x, y, color); // legs are 2 pixels wide
      put(x + 1, y, color);
    });
    put(foot[0], foot[1], 'w'); // sandal
    put(foot[0] + 1, foot[1], 'w');
  };
  leg(FAR_HIP, far, 'S'); // far leg first, so the near leg draws over it
  leg(NEAR_HIP, near, 's');

  if (blade) {
    line([HAND[0], HAND[1] + bob], blade, (x, y) => put(x, y, 'm'));
    put(HAND[0], HAND[1] + bob, 'g');
  }
  return toRows(grid);
}

/** Second idle frame: the upper body sinks one pixel over still feet, like a slow breath. */
function breatheOut(): string[] {
  const rows = [...RONIN];
  for (let y = BODY_ROWS; y > 0; y--) rows[y] = RONIN[y - 1];
  rows[0] = '.'.repeat(RONIN_W);
  return rows;
}

/** The body without hat or sword, turned a quarter so he lies on his back. */
function lyingDown(): string[] {
  const grid = emptyGrid();
  for (let y = 4; y < RONIN_H; y++)
    for (let x = 9; x <= 15; x++) if (RONIN[y][x] !== '.') grid[RONIN_H - 1 - (15 - x)][y] = RONIN[y][x];
  return toRows(grid);
}

export function createRoninArt(scene: Phaser.Scene): void {
  // One texture per frame (not one sheet): each frame's outline stays inside its own canvas.
  const addPose = (pose: Pose, fps: number, loop: boolean, frames: string[][]) => {
    frames.forEach((rows, i) =>
      makeArt(scene, `ronin-${pose}-${i}`, RONIN_W, RONIN_H, (a) => a.rows(rows, KEY, { outline: 'ink' })),
    );
    scene.anims.create({
      key: `ronin-${pose}`,
      frames: frames.map((_, i) => ({ key: `ronin-${pose}-${i}` })),
      frameRate: fps,
      repeat: loop ? -1 : 0,
    });
  };

  makeArt(scene, 'ronin', RONIN_W, RONIN_H, (a) => a.rows(RONIN, KEY, { outline: 'ink' }));
  addPose('idle', 2, true, [RONIN, breatheOut()]);
  for (const pose of POSES) {
    const def = FRAMES[pose];
    if (def) addPose(pose, def.fps, def.loop ?? false, def.frames.map(drawFrame));
  }
  const kneel = drawFrame({ bob: 4, near: [14, 19], far: [8, 19], blade: [23, 17] });
  addPose('dead', 8, false, [kneel, lyingDown()]);

  // The hat on its own: it flies off when he dies.
  makeArt(scene, 'ronin-hat', 16, 6, (a) =>
    a.rows(RONIN.slice(0, 4).map((r) => r.slice(6, 20).replace(/[ms]/g, '.')), KEY, { x: 1, y: 1, outline: 'ink' }),
  );

  // Sword slash: a pixel crescent, thick in the middle and thin at the tips.
  makeArt(scene, 'slash', 28, 24, (a) => {
    const cx = -2;
    const cy = 12;
    for (let y = 0; y < a.h; y++)
      for (let x = 0; x < a.w; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const ang = Math.atan2(dy, dx);
        if (Math.abs(ang) > 1.05) continue;
        const r = Math.hypot(dx, dy);
        const outer = 26;
        const inner = outer - 1.5 - 5 * Math.cos(ang * 1.45);
        if (r <= outer && r >= inner) a.dot(x, y, r < inner + 1 ? 'stoneLight' : 'moon');
      }
  });
}
