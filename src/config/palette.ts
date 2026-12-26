// The game's ONLY colours. Every piece of art and UI picks from this list.
// Rule of thumb:
//   background  -> ink..mist     (dark, low contrast, never used for platforms)
//   terrain     -> stone..roof   (mid tones, always with a light top edge)
//   good things -> moon, gold    (player, lanterns, goal, UI highlights)
//   danger      -> red, blood    (ONLY things that hurt you)

export const PALETTE = {
  // Background
  ink: 0x0b0e1a,
  night: 0x141a2e,
  dusk: 0x1e2744,
  haze: 0x28345a,
  mist: 0x34426b,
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
