// The game's ONLY colours. Every piece of art and UI picks from this list.
// Rule of thumb:
//   UI          -> ink, teal, tan     (dark panels, outlines, borders)
//   background  -> sky..leafBrown     (soft and hazy far away, dark teal up close)
//   terrain     -> stone..snow        (warm, always with a light top edge)
//   good things -> moon, gold, scarf  (player, lanterns, goal, UI highlights)
//   danger      -> red, blood         (ONLY things that hurt you)

export const PALETTE = {
  white: 0xffffff,
  // UI and outlines
  ink: 0x10262a,
  teal: 0x5f8580,
  // Background 1, the field on a golden afternoon
  sky: 0xf3c877,
  skyLow: 0xf8e4b4,
  sun: 0xfff6da,
  farPeak: 0xc9a368,
  farPeakLow: 0xe6c88e,
  midHill: 0x5f8580,
  midHillLow: 0x86a095,
  nearHill: 0x234b4d,
  nearHillDark: 0x173538,
  dryGrass: 0xb98f45,
  dryPlume: 0xe5c583,
  cliff: 0xa79a70,
  cliffLow: 0x7f9384,
  water: 0x9ccabc,
  waterDeep: 0x6fa39a,
  foam: 0xfdf3d6,
  leafGold: 0xc9952f,
  leafBrown: 0x8a5a2b,
  // Background 2, the rooftops at late sunset
  dusk: 0x3d6a66,
  duskMid: 0xb58b50,
  duskLow: 0xe2a550,
  duskSun: 0xfbdc9c,
  duskPeak: 0xa88149,
  farRoof: 0x6f8468,
  farRoofLow: 0xa9925a,
  nearRoof: 0x23484a,
  nearRoofLight: 0x47736e,
  roofHaze: 0x6f8d78,
  // Background 3, above the clouds on a pale gold morning
  morning: 0xe2bf7e,
  morningLow: 0xf7e4b8,
  morningPeak: 0xa3ad8c,
  cloudFar: 0xecd3a2,
  cloud: 0xf9ecca,
  cloudShade: 0xe6cf9f,
  // Terrain
  stone: 0x85745a,
  stoneDark: 0x4d4030,
  stoneLight: 0xcbb994,
  wood: 0x5b3a22,
  woodDark: 0x3a2414,
  tan: 0xd6a766,
  strawGrass: 0xc79a45,
  strawTip: 0xf4d88f,
  roofTile: 0x3f7f82,
  roofLight: 0x9fd0c6,
  snow: 0xf6ead2,
  // Player, safe things, goal
  moon: 0xfff0c2,
  gold: 0xf2c14e,
  straw: 0xc98f3f,
  skin: 0xe0a97e,
  robe: 0x1f3438,
  robeDark: 0x14252a,
  scarf: 0x8fdcc6,
  scarfDark: 0x4f9c8e,
  spirit: 0x1f858a, // the ghost
  // The friend in a race
  friendRobe: 0x6b3fa0,
  friendRobeDark: 0x452a6e,
  friendScarf: 0xd9b3f2,
  friendScarfDark: 0x9a6cc8,
  window: 0xffc766,
  // Danger only
  red: 0xea4242,
  redLight: 0xff9068,
  blood: 0x8a1f30,
} as const;

export type ColorName = keyof typeof PALETTE;

/** A palette colour for the canvas API and CSS, with optional see-through alpha (0..1). */
export function css(name: ColorName, alpha = 1): string {
  const n = PALETTE[name];
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
