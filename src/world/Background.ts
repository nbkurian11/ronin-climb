import Phaser from 'phaser';
import { fit } from '../art/paint';
import { RES, VIEW } from '../config/view';
import { TILE } from '../levels/level1';
import { Waterfall } from './Waterfall';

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
  { key: 'bg-far', areas: ['field', 'roofs'], f: 0.03, bottom: 560, night: true },
  { key: 'bg-mountains', areas: ['field', 'roofs'], f: 0.07, bottom: 600, night: true },
  { key: 'bg-hills', areas: ['field'], f: 0.15, bottom: 580 },
  { key: 'bg-grass', areas: ['field'], f: 0.3, bottom: 560 },
  { key: 'bg-pagodas', areas: ['roofs'], f: 0.18, bottom: 580 },
  { key: 'bg-cloudband', areas: ['roofs'], f: 0.35, bottom: 640, drift: 9, alpha: 0.9 },
  { key: 'bg-cloudsea', areas: ['sky'], f: 0.12, bottom: 610, drift: 3 },
  { key: 'bg-wisps', areas: ['sky'], f: 0.3, bottom: 330, drift: 14, alpha: 0.7 },
];
const WATERFALL = { x: 176, bottom: 512, f: 0.11 }; // between the mountains and the hills

// Area centres, in tiles from the bottom of the level.
const AREA_ROW: Record<Area, number> = { field: 0, roofs: 42, sky: 72 };

interface Layer {
  def: LayerDef;
  sprite: Phaser.GameObjects.TileSprite;
  offset: number;
}

export class Background {
  private layers: Layer[] = [];
  private skies: Partial<Record<Area, Phaser.GameObjects.Image>> = {};
  private stars: Phaser.GameObjects.Image;
  private waterfall: Waterfall;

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

    // One sky per area. The rooftops sky is always solid at the back; the other two fade in over it.
    // (Field and sky never show together, because the rooftops are always between them.)
    pin(fit(scene.add.image(0, 0, 'bg-sky-roofs')).setOrigin(0).setDepth(-102));
    for (const area of ['field', 'sky'] as const)
      this.skies[area] = pin(fit(scene.add.image(0, 0, `bg-sky-${area}`)).setOrigin(0).setDepth(-101));
    this.stars = pin(fit(scene.add.image(0, 0, 'bg-stars')).setOrigin(0).setDepth(-99));
    pin(fit(scene.add.image(W - 200, 108, 'bg-moon')).setDepth(-98)); // clear of the HUD and menu title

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
    const fallsY = WATERFALL.bottom + WATERFALL.f * this.scrollYForRow(AREA_ROW.field);
    this.waterfall = new Waterfall(scene, WATERFALL.x, fallsY, WATERFALL.f, -87.5);

    // Cherry petals drifting past the camera, in front of the scenery and behind the level.
    scene.add
      .particles(0, 0, 'petal', {
        x: { min: -100, max: W },
        y: -10,
        speedX: { min: 18, max: 55 },
        speedY: { min: 22, max: 48 },
        rotate: { start: 0, end: 540 },
        scaleX: { min: 0.25, max: 0.55 },
        scaleY: { min: 0.2, max: 0.5 },
        alpha: { min: 0.45, max: 0.9 },
        lifespan: 16000,
        frequency: 700,
        advance: 16000,
      })
      .setScrollFactor(0)
      .setDepth(-60);
    this.update(0);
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
    this.waterfall.update(deltaMs, w.field);
    for (const area of ['field', 'sky'] as const) this.skies[area]?.setAlpha(w[area]).setVisible(w[area] > 0.01);
    this.stars.setAlpha(0.4 + 0.6 * w.roofs); // brightest in the middle of the night
  }
}

/** White (no change) by day, sliding to a cool blue at night. */
function nightTint(night: number): number {
  const channel = (at: number) => Math.round(255 + (at - 255) * night);
  return (channel(96) << 16) | (channel(104) << 8) | channel(200);
}

const clamp01 = (v: number) => Phaser.Math.Clamp(v, 0, 1);
