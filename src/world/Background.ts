import Phaser from 'phaser';
import { CLOUDS } from '../art/clouds';
import { FALLS, FIELD, STREAK_H } from '../art/field';
import { fit } from '../art/paint';
import { ROOFS } from '../art/roofs';
import { PALETTE } from '../config/palette';
import { RES, VIEW } from '../config/view';
import { TILE } from '../levels/level1';

// The level has three areas as you climb: the field, the rooftops, and above the clouds.
// Each is a few still pictures, back to front. Further ones move less: that's the depth illusion.
// A new area fades in ON TOP of the one below, which stays solid until it's fully covered.
// (Fading one out while the other fades in would show a dark gap halfway.)

/** How a picture is placed. `f` is parallax: 0 = glued to the screen, 1 = moves with the level. */
interface Picture {
  key: string;
  f: number;
  /** From this far below its top, it completely covers what's behind it. A back picture does so everywhere. */
  solid?: number;
}

/** Rows are tiles from the bottom of the level, at the middle of the screen. */
interface AreaDef {
  /**
   * The new area starts to appear at the first row and covers everything at the second.
   * Its near picture fades in during the first half, and its sky behind that in the second.
   */
  fade: [number, number];
  pictures: Picture[];
}

const AREAS: AreaDef[] = [
  {
    fade: [-2, -1], // always there, underneath
    pictures: [{ key: 'field-back', ...FIELD.back }, { key: 'field-mid', ...FIELD.mid }, { key: 'field-near', ...FIELD.near }],
  },
  { fade: [24, 36], pictures: [{ key: 'roofs-back', ...ROOFS.back }, { key: 'roofs-near', ...ROOFS.near }] },
  { fade: [50, 62], pictures: [{ key: 'clouds-back', ...CLOUDS.back }, { key: 'clouds-near', ...CLOUDS.near }] },
];
const WATER_SPEED = 70; // pixels per second: slow, so it stays calmer than the player
const WATER_STOPS = [24, 30]; // rows where the moving water fades into the still copy behind it

interface Area {
  fade: [number, number];
  /** Back to front. The last one's `solid` hides the ones behind it, and so on. */
  pictures: { image: Phaser.GameObjects.Image; solid: number }[];
}

export class Background {
  private areas: Area[];
  private water: Phaser.GameObjects.TileSprite[] = [];
  private moving: (Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite)[] = []; // the water and its mist

  /**
   * @param worldH level height in pixels; pass 0 for a static backdrop (menu screens),
   *               which shows the field area and never scrolls.
   */
  constructor(
    private scene: Phaser.Scene,
    private worldH = 0,
  ) {
    this.areas = AREAS.map(({ fade, pictures }, a) => {
      // Rest each picture's bottom edge on the bottom of the screen where the area first appears.
      // Climbing from there moves it down, so no gap can ever show under it.
      const scrollY = this.scrollYForRow(Math.max(0, fade[0]));
      const images = pictures.map(({ key, f, solid = 0 }, i) => ({
        image: fit(scene.add.image(0, VIEW.h + f * scrollY, key)).setOrigin(0, 1).setScrollFactor(f).setDepth(-100 + a * 10 + i),
        solid,
      }));
      return { fade, pictures: images };
    });
    this.addWater(this.areas[0]);

    // A few leaves drifting past the camera, in front of the scenery and behind the level.
    scene.add
      .particles(0, 0, 'leaf', {
        x: { min: -100, max: VIEW.w },
        y: -10,
        speedX: { min: 14, max: 40 },
        speedY: { min: 20, max: 40 },
        rotate: { start: 0, end: 400 },
        scaleX: { min: 0.35, max: 0.55 },
        scaleY: { min: 0.25, max: 0.5 },
        tint: [PALETTE.leafGold, PALETTE.leafBrown],
        alpha: { min: 0.6, max: 0.9 },
        lifespan: 18000,
        frequency: 1500,
        advance: 18000,
      })
      .setScrollFactor(0)
      .setDepth(-60);
    this.update(0);
  }

  /** The waterfall is part of the field's back picture. Only its water moves. */
  private addWater(field: Area): void {
    const { f } = FIELD.back;
    const bottomY = field.pictures[0].image.y;
    const add = <T extends Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite>(o: T, depth: number): T => {
      this.moving.push(o.setScrollFactor(f).setDepth(depth));
      return o;
    };
    for (const { w, top, bottom } of [FALLS.upper, FALLS.lower]) {
      const strip = this.scene.add
        .tileSprite(FALLS.x, bottomY - top, w, top - bottom, 'water')
        .setOrigin(0.5, 0)
        .setTileScale(w / FALLS.lower.w / RES, 1 / RES); // squeezed to fit the narrow fall
      this.water.push(add(strip, -99.5));
      add(fit(this.scene.add.image(FALLS.x, bottomY - bottom, 'mist')), -99.4); // also hides where the falls meet
    }
  }

  /** Camera scrollY that centres the view on a row (tiles from the bottom). Menu mode: 0. */
  private scrollYForRow(row: number): number {
    if (!this.worldH) return 0;
    const H = VIEW.h;
    const centreY = this.worldH - row * TILE - TILE / 2;
    return Phaser.Math.Clamp(centreY - H / 2, 0, this.worldH - H);
  }

  update(deltaMs: number): void {
    const { scrollY } = this.scene.cameras.main;
    const row = this.worldH ? (this.worldH - (scrollY + VIEW.h / 2)) / TILE : 0;
    const top = (o: Phaser.GameObjects.Image) => o.y - o.displayHeight - o.scrollFactorY * scrollY;

    // From the front picture to the back one. `hiddenFrom` is how far down the screen the
    // pictures so far cover completely. What's behind that isn't drawn: it costs time for nothing.
    let hiddenFrom: number = VIEW.h;
    for (const { fade: [start, end], pictures } of [...this.areas].reverse()) {
      const middle = (start + end) / 2;
      const front = Phaser.Math.SmoothStep(row, start, middle);
      const back = Phaser.Math.SmoothStep(row, middle, end);
      [...pictures].reverse().forEach(({ image, solid }, i, { length }) => {
        const alpha = i === length - 1 ? back : front;
        const height = Math.min(image.displayHeight, hiddenFrom - top(image));
        image.setAlpha(alpha).setVisible(alpha > 0.003 && height > 0);
        image.setCrop(0, 0, image.width, Math.ceil(height * RES));
        if (alpha === 1) hiddenFrom = Math.min(hiddenFrom, Math.max(0, top(image) + solid));
      });
    }
    // The water stops moving, unseen, before the field's sky changes: a still copy is in the picture behind.
    const flowing = this.worldH ? 1 - Phaser.Math.SmoothStep(row, WATER_STOPS[0], WATER_STOPS[1]) : 1;
    for (const o of this.moving) o.setAlpha(flowing).setVisible(flowing > 0.003);
    for (const strip of this.water) strip.tilePositionY = (strip.tilePositionY - (WATER_SPEED * deltaMs * RES) / 1000) % (STREAK_H * RES);
  }
}
