import Phaser from 'phaser';
import { fit } from '../art/paint';
import { playPose, type Outfit } from '../art/ronin';
import { css, PALETTE } from '../config/palette';
import { text } from '../ui/text';
import type { SnapshotSource } from '../../shared/snapshot';

/**
 * A second ronin who isn't you: the see-through ghost of your best run, or a friend in a race,
 * who is solid and wears another colour. It has no physics, so it can't touch anything. It only asks its source "where were you at this time?" and doesn't know
 * whether the answer comes from a saved run or from another player.
 */
export class OtherRonin extends Phaser.GameObjects.Sprite {
  private label: Phaser.GameObjects.Text;
  private outfit: Outfit;
  /** Its dot on the height marker. */
  readonly dot: { color: number; alpha: number };

  constructor(
    scene: Phaser.Scene,
    private source: SnapshotSource,
    look: 'ghost' | 'friend',
    name: string,
  ) {
    const outfit = look === 'friend' ? 'friend' : 'ronin';
    super(scene, 0, 0, `${outfit}-idle-0`);
    this.outfit = outfit;
    this.dot = look === 'friend' ? { color: PALETTE.friendRobe, alpha: 1 } : { color: PALETTE.water, alpha: 0.7 };
    scene.add.existing(this);
    fit(this).setDepth(3).setVisible(false);
    // "Screen" lightens: his dark robe turns the tint colour and his hat nearly white. So he
    // glows in one colour on any background, while the real ronin is dark with a gold sash.
    if (look === 'ghost') this.setAlpha(0.85).setTint(PALETTE.spirit).setTintMode(Phaser.TintModes.SCREEN);
    this.label = text(scene, 0, 0, name).setOrigin(0.5, 1).setScale(0.75).setDepth(3).setVisible(false);
    this.label.setStroke(css('ink'), 5); // the sky is as pale as the words
  }

  /** Set when a panel is open: its right edge on screen. The label moves aside instead of going under it. */
  panelRight: number | undefined;

  /** Change the name above it. */
  describe(name: string): void {
    this.label.setText(name);
  }

  show(t: number): void {
    const now = this.source.at(t);
    this.setVisible(now !== undefined);
    this.label.setVisible(now !== undefined);
    if (!now) return;
    this.setPosition(now.x, now.y).setFlipX(now.facing === -1);
    this.label.setPosition(now.x, now.y - 26);
    if (this.panelRight !== undefined) {
      const edge = this.scene.cameras.main.scrollX + this.panelRight;
      const half = this.label.displayWidth / 2;
      if (Math.abs(now.x - edge) < half + 8) this.label.x = edge + half + 8;
    }
    playPose(this, now.pose, 1, this.outfit);
  }
}
