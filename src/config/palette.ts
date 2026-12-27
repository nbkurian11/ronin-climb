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
  // Still the old look: the rooftops and clouds, until they're redone
  farRange: 0x7a4590,
  farRangeLow: 0xb05f8f,
  range: 0x432c6c,
  rangeLow: 0x6f4486,
  rangeRim: 0xe08fa0,
  violetTop: 0x0e1240,
  violetMid: 0x2b2d80,
  violetLow: 0x6a48ad,
  tower: 0x2c2464,
  towerDark: 0x17133c,
  towerRim: 0x7a66c8,
  cloud: 0x4a4796,
  cloudRim: 0x9d91de,
  dawnTop: 0x1d3380,
  dawnMid: 0x5a5fba,
  dawnLow: 0xc874ac,
  dawnGlow: 0xffb592,
  dawnCloud: 0x6d57a8,
  dawnCloudRim: 0xffc0cc,
  petal: 0xffb7cb,
  gate: 0xd2473a,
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
