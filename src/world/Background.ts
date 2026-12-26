import Phaser from 'phaser';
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
}

// Back to front. Further layers have smaller f, so they move less: that's the depth illusion.
const LAYERS: LayerDef[] = [
  { key: 'bg-mountains', areas: ['field', 'roofs'], f: 0.06, bottom: 530 },
  { key: 'bg-hills', areas: ['field'], f: 0.15, bottom: 560 },
  { key: 'bg-grass', areas: ['field'], f: 0.3, bottom: 556 },
  { key: 'bg-pagodas', areas: ['roofs'], f: 0.18, bottom: 540 },
  { key: 'bg-cloudband', areas: ['roofs'], f: 0.35, bottom: 610, drift: 6, alpha: 0.85 },
  { key: 'bg-cloudsea', areas: ['sky'], f: 0.12, bottom: 570 },
  { key: 'bg-wisps', areas: ['sky'], f: 0.3, bottom: 330, drift: 10, alpha: 0.6 },
];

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
  private stars: Phaser.GameObjects.TileSprite;

  /**
   * @param worldH level height in pixels; pass 0 for a static backdrop (menu screens),
   *               which shows the field area and never scrolls.
   */
  constructor(
    private scene: Phaser.Scene,
    private worldH = 0,
  ) {
    const { width: W, height: H } = scene.scale;
    const pin = <T extends Phaser.GameObjects.Components.ScrollFactor>(o: T) => o.setScrollFactor(0);

    // One sky per area. The rooftops sky is always solid at the back; the other two fade in over it.
    // (Field and sky never show together, because the rooftops are always between them.)
    pin(scene.add.image(0, 0, 'bg-sky-roofs').setOrigin(0).setDepth(-102));
    for (const area of ['field', 'sky'] as const)
      this.skies[area] = pin(scene.add.image(0, 0, `bg-sky-${area}`).setOrigin(0).setDepth(-101));
    this.stars = pin(scene.add.tileSprite(0, 0, W, H, 'bg-stars').setOrigin(0).setDepth(-99));
    pin(scene.add.image(W - 200, 108, 'bg-moon').setDepth(-98)); // clear of the HUD and menu title

    LAYERS.forEach((def, i) => {
      // An object with scrollFactor f appears on screen at  worldY - f * cameraScrollY.
      // We want it at `bottom` when the camera is at its area's centre, so solve for worldY.
      const worldY = def.bottom + def.f * this.scrollYForRow(AREA_ROW[def.areas[0]]);
      const tex = scene.textures.get(def.key).getSourceImage();
      const sprite = scene.add
        .tileSprite(0, worldY, W, tex.height, def.key)
        .setOrigin(0, 1)
        .setScrollFactor(0, def.f) // x handled manually below, so strips can repeat forever
        .setDepth(-90 + i);
      this.layers.push({ def, sprite, offset: 0 });
    });
    this.update(0);
  }

  /** Camera scrollY that centres the view on a row (tiles from the bottom). Menu mode: 0. */
  private scrollYForRow(row: number): number {
    if (!this.worldH) return 0;
    const H = this.scene.scale.height;
    const centreY = this.worldH - row * TILE - TILE / 2;
    return Phaser.Math.Clamp(centreY - H / 2, 0, this.worldH - H);
  }

  update(deltaMs: number): void {
    const cam = this.scene.cameras.main;
    // Which row is the camera looking at? Then how much of each area is "on"?
    const row = this.worldH ? (this.worldH - cam.midPoint.y) / TILE : 0;
    const w = { field: clamp01((34 - row) / 8), sky: clamp01((row - 54) / 8), roofs: 0 };
    w.roofs = clamp01(1 - w.field - w.sky);

    for (const layer of this.layers) {
      const { def, sprite } = layer;
      layer.offset += ((def.drift ?? 0) * deltaMs) / 1000;
      sprite.tilePositionX = cam.scrollX * def.f + layer.offset;
      const weight = Math.min(1, def.areas.reduce((sum, a) => sum + w[a], 0));
      sprite.setAlpha(weight * (def.alpha ?? 1));
      sprite.setVisible(weight > 0.01); // skip drawing fully faded layers
    }
    for (const area of ['field', 'sky'] as const) this.skies[area]?.setAlpha(w[area]).setVisible(w[area] > 0.01);
    this.stars.setAlpha(0.4 + 0.6 * w.roofs); // brightest in the middle of the night
  }
}

const clamp01 = (v: number) => Phaser.Math.Clamp(v, 0, 1);
