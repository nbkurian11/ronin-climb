import Phaser from 'phaser';
import { fit } from '../art/paint';
import { playPose } from '../art/ronin';
import { css } from '../config/palette';
import { text } from '../ui/text';
import type { SnapshotSource } from '../../shared/snapshot';

/**
 * A see-through ronin that shows someone else's run. It has no physics, so it can't touch
 * anything. It only asks its source "where were you at this time?" and doesn't know
 * whether the answer comes from a saved run or from another player.
 */
export class Ghost extends Phaser.GameObjects.Sprite {
  private label: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    private source: SnapshotSource,
    tint: number,
    name: string,
  ) {
    super(scene, 0, 0, 'ronin-idle-0');
    scene.add.existing(this);
    // "Screen" lightens: his dark robe turns the tint colour and his hat nearly white. So he
    // glows in one colour on any background, while the real ronin is dark with a gold sash.
    fit(this).setDepth(3).setAlpha(0.85).setTint(tint).setTintMode(Phaser.TintModes.SCREEN).setVisible(false);
    this.label = text(scene, 0, 0, name).setOrigin(0.5, 1).setScale(0.75).setDepth(3).setVisible(false);
    this.label.setStroke(css('ink'), 5); // the sky is as pale as the words
  }

  /** Set when a panel is open: its right edge on screen. The label moves aside instead of going under it. */
  panelRight: number | undefined;

  /** Change the name above it, and fade it when that player isn't there. */
  describe(name: string, away: boolean): void {
    this.label.setText(name);
    this.setAlpha(away ? 0.35 : 0.85);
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
    playPose(this, now.pose);
  }
}
