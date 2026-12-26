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

export function createRoninArt(scene: Phaser.Scene): void {
  makeArt(scene, 'ronin', RONIN_W, RONIN_H, (a) =>
    a.rows(RONIN, { g: 'gold', t: 'tan', k: 'ink', m: 'moon', s: 'stoneLight', w: 'wood' }, { outline: 'ink' }),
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
