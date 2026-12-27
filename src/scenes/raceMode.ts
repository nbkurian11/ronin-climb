import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import type { RaceClient } from '../net/raceClient';
import { showRoomInAddress } from '../net/serverUrl';
import type { Snapshot } from '../../shared/snapshot';
import { PALETTE } from '../config/palette';
import { Ghost } from '../objects/Ghost';
import { Pacer } from '../replay/pacer';
import type { Hud } from '../ui/Hud';

/**
 * Everything GameScene does differently in an online race. The scene makes one of these
 * per race and calls it; in single player it doesn't exist, so nothing here can break that.
 */
export class RaceMode {
  private startAt: number | null;
  private shown = '';
  private pacer = new Pacer();
  readonly rival: Ghost;

  constructor(
    private scene: Phaser.Scene,
    readonly client: RaceClient,
    private hud: Hud,
  ) {
    this.startAt = client.room?.startAt ?? null;
    this.rival = new Ghost(scene, client.rival, PALETTE.petal, 'Friend');
    const stop = client.onChange(() => this.roomChanged());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  }

  /** Milliseconds since "go". It follows the real clock, so it runs even if the game stutters. */
  get time(): number {
    return this.client.raceTime() ?? 0;
  }

  /** Call every frame until the race starts. */
  countDown(): void {
    const label = this.time < 0 ? String(Math.min(3, Math.ceil(-this.time / 1000))) : 'Go!';
    if (label === this.shown) return;
    this.shown = label;
    this.hud.countdown(label, label === 'Go!');
    if (label === 'Go!') sfx.go();
    else sfx.count();
  }

  /** Call every frame after moving, with where you are now. */
  moved(me: Snapshot): void {
    if (this.pacer.due(me.t)) this.client.sendPosition(me);
  }

  leave(): void {
    this.client.leave();
    showRoomInAddress(undefined);
    this.scene.scene.start('Menu');
  }

  private roomChanged(): void {
    const { room } = this.client;
    if (room && room.startAt !== null && room.startAt !== this.startAt) {
      this.scene.scene.stop('Pause');
      this.scene.scene.restart({ race: this.client });
    }
  }
}
