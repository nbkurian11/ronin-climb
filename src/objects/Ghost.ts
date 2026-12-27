import Phaser from 'phaser';
import { fit } from '../art/paint';
import { playPose } from '../art/ronin';
import type { SnapshotSource } from '../replay/snapshot';

/**
 * A see-through ronin that shows someone else's run. It has no physics, so it can't touch
 * anything. It only asks its source "where were you at this time?" and doesn't know
 * whether the answer comes from a saved run or from another player.
 */
export class Ghost extends Phaser.GameObjects.Sprite {
  constructor(
    scene: Phaser.Scene,
    private source: SnapshotSource,
    tint: number,
  ) {
    super(scene, 0, 0, 'ronin-idle-0');
    scene.add.existing(this);
    fit(this).setDepth(3).setAlpha(0.55).setTint(tint).setVisible(false);
  }

  show(t: number): void {
    const now = this.source.at(t);
    this.setVisible(now !== undefined);
    if (!now) return;
    this.setPosition(now.x, now.y).setFlipX(now.facing === -1);
    playPose(this, now.pose);
  }
}
