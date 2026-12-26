// The game's ONLY colours. Every piece of art and UI picks from this list.
// Rule of thumb:
//   UI          -> ink..mist     (dark panels, outlines, borders)
//   background  -> the sunset, violet and dawn groups (never used for platforms)
//   terrain     -> stone..snow   (mid tones, always with a light top edge)
//   good things -> moon, gold, scarf (player, lanterns, goal, UI highlights)
//   danger      -> red, blood    (ONLY things that hurt you; the shrine gate is the one exception)

export const PALETTE = {
  white: 0xffffff,
  // UI and outlines
  ink: 0x0b0e1a,
  night: 0x141a2e,
  haze: 0x3a4a7a,
  // Background 1, the field at sunset
  sunsetTop: 0x1f1c50,
  sunsetMid: 0x6a3186,
  sunsetLow: 0xc2507a,
  sunsetGlow: 0xf0935f,
  farPeak: 0x7a4590,
  farPeakLow: 0xb05f8f,
  peak: 0x432c6c,
  peakLow: 0x6f4486,
  rim: 0xe08fa0,
  cliff: 0x3a2f63,
  cliffDark: 0x201c44,
  hill: 0x24595a,
  hillDark: 0x123338,
  hillRim: 0x63a583,
  grass: 0x0f2a30,
  grassTip: 0x4f9468,
  water: 0x7cc4e8,
  waterDeep: 0x3b6fb0,
  foam: 0xeaf8ff,
  petal: 0xffb7cb,
  // Background 2, the rooftops at night
  violetTop: 0x0e1240,
  violetMid: 0x2b2d80,
  violetLow: 0x6a48ad,
  tower: 0x2c2464,
  towerDark: 0x17133c,
  towerRim: 0x7a66c8,
  window: 0xffb95e,
  cloud: 0x4a4796,
  cloudRim: 0x9d91de,
  // Background 3, dawn above the clouds
  dawnTop: 0x1d3380,
  dawnMid: 0x5a5fba,
  dawnLow: 0xc874ac,
  dawnGlow: 0xffb592,
  dawnCloud: 0x6d57a8,
  dawnCloudRim: 0xffc0cc,
  // Terrain
  stone: 0x5b6684,
  stoneDark: 0x343c58,
  stoneLight: 0x9aa7c7,
  wood: 0x7d4f2e,
  woodDark: 0x4a2c1b,
  tan: 0xd09a60,
  moss: 0x4f9a55,
  leaf: 0x9fd86a,
  roofTile: 0x3f8f9a,
  roofLight: 0x86d3d6,
  snow: 0xf3e6f5,
  // Player, safe things, goal
  moon: 0xf4ecd0,
  gold: 0xf2c14e,
  straw: 0xc98f3f,
  skin: 0xe0a97e,
  robe: 0x6f7fb8,
  robeDark: 0x46548a,
  scarf: 0x35c2b0,
  scarfDark: 0x1d7f7c,
  gate: 0xd2473a,
  // Danger only
  red: 0xea4242,
  blood: 0x8a1f30,
} as const;

export type ColorName = keyof typeof PALETTE;

/** A palette colour for the canvas API and CSS, with optional see-through alpha (0..1). */
export function css(name: ColorName, alpha = 1): string {
  const n = PALETTE[name];
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
