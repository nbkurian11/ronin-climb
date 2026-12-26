import Phaser from 'phaser';
import { makeArt } from './pixel';

// The oni: 14 x 14 art pixels, two walking frames. Red means danger (see palette.ts).
//   m moon (horns, fangs)   r red   b blood (shadow)   g gold (eyes, tiger-skin cloth)   k ink
const BODY = [
  '..m........m..',
  '..mm......mm..',
  '..mrrrrrrrrm..',
  '.rrrrrrrrrrrr.',
  '.rrkkrrrrkkrr.',
  '.rrggrrrrggrr.',
  '.rrrrrrrrrrrr.',
  '.rrkmkkkkmkrr.',
  '.rrkkkkkkkkrr.',
  '.brrrrrrrrrrb.',
  '.bggkggkggkgb.',
  '..gkggkggkgg..',
];
const LEGS = [
  ['..rrr....rrr..', '..bbb....bbb..'], // feet apart
  ['...rrr..rrr...', '...bbb..bbb...'], // feet together
];
const KEY = { m: 'moon', r: 'red', b: 'blood', g: 'gold', k: 'ink' } as const;

export function createOniArt(scene: Phaser.Scene): void {
  LEGS.forEach((legs, i) => makeArt(scene, `oni-${i}`, 14, 14, (a) => a.rows([...BODY, ...legs], KEY)));
  scene.anims.create({
    key: 'oni-walk',
    frames: LEGS.map((_, i) => ({ key: `oni-${i}` })),
    frameRate: 5,
    repeat: -1,
  });
}
