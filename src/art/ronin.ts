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

// ---------------------------------------------------------------------------
// RUN CYCLE: 4 frames. The upper body (hat to hakama, rows 0-14) is reused from
// the idle pose; only the legs are drawn per frame, plus a 1-pixel bob.
//   frame 0: contact  - near leg forward, far leg back, body down 1
//   frame 1: passing  - near leg planted under the body, far foot kicked up behind
//   frame 2: contact  - legs swapped
//   frame 3: passing  - legs swapped
// The near leg uses stoneLight and the far leg stone, so you can tell them apart.
// Every frame is the same 25x20 size, so the hitbox (offset 18, 14x36) never moves.
// ---------------------------------------------------------------------------
type Foot = [x: number, y: number];
const RUN: { bob: number; near: Foot; far: Foot }[] = [
  { bob: 1, near: [15, 19], far: [7, 19] },
  { bob: 0, near: [12, 19], far: [8, 17] },
  { bob: 1, near: [7, 19], far: [15, 19] },
  { bob: 0, near: [8, 17], far: [12, 19] },
];
const NEAR_HIP = 13; // x of the near leg's hip (the side facing forward)
const FAR_HIP = 10;

function runFrame(f: number): string[] {
  const { bob, near, far } = RUN[f];
  const grid = Array.from({ length: RONIN_H }, () => Array<string>(RONIN_W).fill('.'));
  RONIN.slice(0, 15).forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== '.' && y + bob < RONIN_H) grid[y + bob][x] = ch;
    }),
  );
  const hipY = 15 + bob;
  const leg = (hipX: number, [fx, fy]: Foot, color: string) => {
    const steps = Math.max(Math.abs(fx - hipX), Math.abs(fy - hipY), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(hipX + ((fx - hipX) * i) / steps);
      const y = Math.round(hipY + ((fy - hipY) * i) / steps);
      grid[y][x] = color; // legs are 2 pixels wide
      grid[y][x + 1] = color;
    }
    grid[fy][fx] = 'w'; // sandal
    grid[fy][fx + 1] = 'w';
  };
  leg(FAR_HIP, far, 'S'); // far leg first, so the near leg draws over it
  leg(NEAR_HIP, near, 's');
  return grid.map((r) => r.join(''));
}

export function createRoninArt(scene: Phaser.Scene): void {
  makeArt(scene, 'ronin', RONIN_W, RONIN_H, (a) => a.rows(RONIN, KEY, { outline: 'ink' }));

  // One texture per frame (not one sheet): each frame's outline stays inside its own canvas.
  RUN.forEach((_, i) =>
    makeArt(scene, `ronin-run-${i}`, RONIN_W, RONIN_H, (a) => a.rows(runFrame(i), KEY, { outline: 'ink' })),
  );
  scene.anims.create({
    key: 'ronin-run',
    frames: RUN.map((_, i) => ({ key: `ronin-run-${i}` })),
    frameRate: 12,
    repeat: -1,
  });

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
