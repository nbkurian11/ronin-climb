import Phaser from 'phaser';
import { FALLS, FIELD, STREAK_H } from '../art/field';
import { fit } from '../art/paint';
import { PALETTE } from '../config/palette';
import { RES, VIEW } from '../config/view';
import { TILE } from '../levels/level1';

// The level has three areas as you climb. Each background layer belongs to one or
// more areas and fades in/out as the camera moves between them.
type Area = 'field' | 'roofs' | 'sky';

interface LayerDef {
  key: string;
  areas: Area[];
  /** Vertical parallax: 0 = glued to the screen, 1 = moves with the level. */
  f: number;
  /** Where the layer's bottom edge sits on screen when the camera is at its area's centre. */
  bottom: number;
  /** Sideways drift in pixels per second (clouds). */
  drift?: number;
  alpha?: number;
  /** Darken and cool this layer at night, over the rooftops. */
  night?: boolean;
}

// Back to front. Further layers have smaller f, so they move less: that's the depth illusion.
const LAYERS: LayerDef[] = [
  { key: 'bg-far', areas: ['roofs'], f: 0.03, bottom: 560, night: true },
  { key: 'bg-mountains', areas: ['roofs'], f: 0.07, bottom: 600, night: true },
  { key: 'bg-pagodas', areas: ['roofs'], f: 0.18, bottom: 580 },
  { key: 'bg-cloudband', areas: ['roofs'], f: 0.35, bottom: 640, drift: 9, alpha: 0.9 },
  { key: 'bg-cloudsea', areas: ['sky'], f: 0.12, bottom: 610, drift: 3 },
  { key: 'bg-wisps', areas: ['sky'], f: 0.3, bottom: 330, drift: 14, alpha: 0.7 },
];
const WATER_SPEED = 70; // pixels per second: slow, so it stays calmer than the player

// Area centres, in tiles from the bottom of the level.
const AREA_ROW: Record<Area, number> = { field: 0, roofs: 42, sky: 72 };

interface Layer {
  def: LayerDef;
  sprite: Phaser.GameObjects.TileSprite;
  offset: number;
}

export class Background {
  private layers: Layer[] = [];
  private roofsSky: Phaser.GameObjects.Image;
  private cloudsSky: Phaser.GameObjects.Image;
  private night: Phaser.GameObjects.Image[]; // stars and moon
  private field: (Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite)[] = [];
  private water: Phaser.GameObjects.TileSprite[] = [];
  /** The field's three pictures, each with the one in front that hides its lower part. */
  private hidden: { image: Phaser.GameObjects.Image; front: Phaser.GameObjects.Image; solid: number }[] = [];

  /**
   * @param worldH level height in pixels; pass 0 for a static backdrop (menu screens),
   *               which shows the field area and never scrolls.
   */
  constructor(
    private scene: Phaser.Scene,
    private worldH = 0,
  ) {
    const { w: W } = VIEW;
    const pin = <T extends Phaser.GameObjects.Components.ScrollFactor>(o: T) => o.setScrollFactor(0);

    this.roofsSky = pin(fit(scene.add.image(0, 0, 'bg-sky-roofs')).setOrigin(0).setDepth(-102));
    this.cloudsSky = pin(fit(scene.add.image(0, 0, 'bg-sky-sky')).setOrigin(0).setDepth(-101));
    this.night = [
      pin(fit(scene.add.image(0, 0, 'bg-stars')).setOrigin(0).setDepth(-99)),
      pin(fit(scene.add.image(W - 200, 108, 'bg-moon')).setDepth(-98)), // clear of the HUD
    ];
    this.addField();

    LAYERS.forEach((def, i) => {
      // An object with scrollFactor f appears on screen at  worldY - f * cameraScrollY.
      // We want it at `bottom` when the camera is at its area's centre, so solve for worldY.
      const worldY = def.bottom + def.f * this.scrollYForRow(AREA_ROW[def.areas[0]]);
      const tex = scene.textures.get(def.key).getSourceImage();
      const sprite = scene.add
        .tileSprite(0, worldY, W, tex.height / RES, def.key)
        .setTileScale(1 / RES)
        .setOrigin(0, 1)
        .setScrollFactor(0, def.f) // x handled manually below, so strips can repeat forever
        .setDepth(-90 + i * 2);
      this.layers.push({ def, sprite, offset: 0 });
    });

    // A few leaves drifting past the camera, in front of the scenery and behind the level.
    scene.add
      .particles(0, 0, 'leaf', {
        x: { min: -100, max: W },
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

  /** The field: three pictures and the moving water. The level is only a little wider than the screen, so nothing repeats. */
  private addField(): void {
    const place = <T extends Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite>(o: T, f: number, depth: number): T => {
      this.field.push(o.setScrollFactor(f).setDepth(depth));
      return o;
    };
    /** Screen height -> level height, for something with parallax f, with the camera at the bottom of the level. */
    const y = (onScreen: number, f: number) => onScreen + f * this.scrollYForRow(AREA_ROW.field);
    const { back, mid, near } = FIELD;
    const { h: H } = VIEW;
    const image = (key: string, bottom: number, f: number, depth: number) =>
      place(fit(this.scene.add.image(0, y(bottom, f), key)).setOrigin(0, 1), f, depth);

    const backImage = image('field-back', H, back.f, -100);
    for (const { w, top, bottom } of [FALLS.upper, FALLS.lower]) {
      const strip = this.scene.add
        .tileSprite(FALLS.x, y(H - top, back.f), w, top - bottom, 'water')
        .setOrigin(0.5, 0)
        .setTileScale(w / FALLS.lower.w / RES, 1 / RES); // squeezed to fit the narrow fall
      this.water.push(place(strip, back.f, -99.5));
      place(fit(this.scene.add.image(FALLS.x, y(H - bottom, back.f), 'mist')), back.f, -99.4); // also hides where the falls meet
    }
    const midImage = image('field-mid', H, mid.f, -97);
    const nearImage = image('field-near', H, near.f, -96);
    this.hidden = [
      { image: backImage, front: midImage, solid: mid.solid },
      { image: midImage, front: nearImage, solid: near.solid },
    ];
  }

  /** Camera scrollY that centres the view on a row (tiles from the bottom). Menu mode: 0. */
  private scrollYForRow(row: number): number {
    if (!this.worldH) return 0;
    const H = VIEW.h;
    const centreY = this.worldH - row * TILE - TILE / 2;
    return Phaser.Math.Clamp(centreY - H / 2, 0, this.worldH - H);
  }

  update(deltaMs: number): void {
    const cam = this.scene.cameras.main;
    // Which row is the camera looking at? Then how much of each area is "on"?
    const row = this.worldH ? (this.worldH - (cam.scrollY + VIEW.h / 2)) / TILE : 0;
    const w = { field: clamp01((34 - row) / 8), sky: clamp01((row - 54) / 8), roofs: 0 };
    w.roofs = clamp01(1 - w.field - w.sky);

    for (const layer of this.layers) {
      const { def, sprite } = layer;
      layer.offset += ((def.drift ?? 0) * deltaMs) / 1000;
      sprite.tilePositionX = (cam.scrollX * def.f + layer.offset) * RES; // measured in texture pixels
      const weight = Math.min(1, def.areas.reduce((sum, a) => sum + w[a], 0));
      sprite.setAlpha(weight * (def.alpha ?? 1));
      if (def.night) sprite.setTint(nightTint(w.roofs));
      sprite.setVisible(weight > 0.01); // skip drawing fully faded layers
    }
    for (const o of this.field) o.setAlpha(w.field).setVisible(w.field > 0.01);
    // Don't draw the part of each picture that's hidden behind the next one: it costs time for nothing.
    // While the field fades out it's see-through, so then everything is needed.
    const top = (o: Phaser.GameObjects.Image) => o.y - o.displayHeight - o.scrollFactorY * cam.scrollY;
    for (const { image, front, solid } of this.hidden)
      image.setCrop(0, 0, image.width, w.field < 1 ? image.height : Math.ceil((top(front) + solid - top(image)) * RES));
    for (const strip of this.water) strip.tilePositionY = (strip.tilePositionY - (WATER_SPEED * deltaMs * RES) / 1000) % (STREAK_H * RES);
    // Never draw a sky that's completely covered by another one.
    this.roofsSky.setVisible(w.roofs > 0.01);
    this.cloudsSky.setAlpha(w.sky).setVisible(w.sky > 0.01);
    this.night[0].setAlpha((1 - w.field) * (0.4 + 0.6 * w.roofs));
    this.night[1].setAlpha(1 - w.field);
    for (const o of this.night) o.setVisible(w.field < 0.99);
  }
}

/** White (no change) by day, sliding to a cool blue at night. */
function nightTint(night: number): number {
  const channel = (at: number) => Math.round(255 + (at - 255) * night);
  return (channel(96) << 16) | (channel(104) << 8) | channel(200);
}

const clamp01 = (v: number) => Phaser.Math.Clamp(v, 0, 1);
