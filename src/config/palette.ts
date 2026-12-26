// The game's ONLY colours. Every piece of art and UI picks from this list.
// Rule of thumb:
//   UI          -> ink..mist     (dark panels, outlines, borders)
//   background  -> the sunset, violet and dawn groups (never used for platforms)
//   terrain     -> stone..roof   (mid tones, always with a light top edge)
//   good things -> moon, gold    (player, lanterns, goal, UI highlights)
//   danger      -> red, blood    (ONLY things that hurt you)

export const PALETTE = {
  // UI and outlines
  ink: 0x0b0e1a,
  night: 0x141a2e,
  dusk: 0x1e2744,
  haze: 0x28345a,
  mist: 0x34426b,
  // Background 1, the field at sunset: sky from top to horizon, then the scenery
  sunsetTop: 0x1f1c50,
  sunsetMid: 0x5b2c78,
  sunsetLow: 0xa9456f,
  sunsetGlow: 0xd97a56,
  peak: 0x47306f,
  peakRim: 0x8a4f91,
  hill: 0x1d484d,
  hillRim: 0x3a7d68,
  grass: 0x112d31,
  grassRim: 0x3f7a4c,
  // Background 2, the rooftops at night
  violetTop: 0x0e1240,
  violetMid: 0x272a78,
  violetLow: 0x5a3f9c,
  tower: 0x231d52,
  towerRim: 0x5f4da6,
  window: 0xe6a04a,
  cloud: 0x43408c,
  cloudRim: 0x8478c8,
  // Background 3, dawn above the clouds
  dawnTop: 0x1b2d73,
  dawnMid: 0x4d52a8,
  dawnLow: 0xb4659c,
  dawnGlow: 0xe89a86,
  dawnCloud: 0x5e4a96,
  dawnCloudRim: 0xe598b4,
  // Terrain
  stone: 0x56607f,
  stoneLight: 0x8a96b5,
  wood: 0x7a4e2d,
  tan: 0xb9844f,
  bamboo: 0x4f7d4a,
  leaf: 0x8fbf5a,
  roof: 0x3b7a86,
  // Player, safe things, goal
  moon: 0xf4ecd0,
  gold: 0xf2c14e,
  // Danger only
  red: 0xe23d3d,
  blood: 0x861f2b,
} as const;

export type ColorName = keyof typeof PALETTE;

/** 0xf4ecd0 -> "#f4ecd0", for the HTML canvas API and CSS. */
export const css = (name: ColorName) => '#' + PALETTE[name].toString(16).padStart(6, '0');

// One art pixel = PX game pixels. All textures are drawn on this grid,
// so a 32px tile is 16x16 art pixels and every pixel on screen is the same size.
export const PX = 2;
