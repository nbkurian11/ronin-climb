import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import type { Problem, RaceClient } from '../net/raceClient';
import { showRoomInAddress } from '../net/serverUrl';
import type { Snapshot } from '../../shared/snapshot';
import { OtherRonin } from '../objects/OtherRonin';
import { Pacer } from '../replay/pacer';
import { RACE_PANEL, type Hud } from '../ui/Hud';
import { formatTime } from '../util/time';

/** Said when there's no way back into the race. You can always keep climbing. */
const LOST: Partial<Record<Problem, string>> = {
  offline: 'Connection lost. You can still finish your climb.',
  'lost-place': 'You were gone too long to rejoin. You can still finish your climb.',
  replaced: 'This race was opened in another window.',
};

/** Stop saying "Checking times..." if the server hasn't confirmed your finish after this long. */
const UNCONFIRMED_MS = 10_000;

/**
 * Everything GameScene does differently in an online race. The scene makes one of these
 * per race and calls it; in single player it doesn't exist, so nothing here can break that.
 */
export class RaceMode {
  /** The real clock when this frame started. Movement goes by it too, so a position always matches its time. */
  frameAt: number | undefined;
  private startAt: number | null;
  private shown = '';
  private pacer = new Pacer();
  private mine: Snapshot | undefined; // your finish
  private unconfirmed = false; // your finish, after waiting a while
  private rivalDone = false;
  private rivalLeft = false;
  readonly rival: OtherRonin;

  constructor(
    private scene: Phaser.Scene,
    readonly client: RaceClient,
    private hud: Hud,
  ) {
    this.startAt = client.room?.startAt ?? null;
    this.rival = new OtherRonin(scene, client.rival, 'friend', 'Friend');
    const stop = client.onChange(() => this.roomChanged());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
    this.roomChanged(); // after a refresh, the other player may already be away or finished
  }

  /** Milliseconds since "go". It follows the real clock, so it runs even if the game stutters. */
  get time(): number {
    return this.startAt === null ? 0 : this.client.clock.since(this.startAt, this.frameAt);
  }

  /** Call every frame until the race starts. */
  countDown(): void {
    if (this.time > 1000) return; // came back to a race that's already going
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

  /** You're at the gate. */
  finished(me: Snapshot): void {
    this.mine = me;
    this.client.sendFinish(me);
    // Send it again until the server confirms, in case the connection drops right now.
    const again = this.scene.time.addEvent({
      delay: 2000,
      loop: true,
      callback: () => (this.confirmed ? again.remove() : this.client.sendFinish(me)),
    });
    this.scene.time.delayedCall(UNCONFIRMED_MS, () => {
      this.unconfirmed = !this.confirmed;
      this.showResults();
    });
    this.showResults();
  }

  /** Enter on the results screen. */
  rematch(): void {
    const { room } = this.client;
    if (!room || room.rival === 'none') this.scene.scene.start('Lobby', { client: room && this.client });
    else if (room.result) this.client.ready();
  }

  private get confirmed(): boolean {
    const { room } = this.client;
    return !room || room.result !== null || room.times[room.you] !== null;
  }

  private showResults(): void {
    const { room } = this.client;
    if (!this.mine) return;
    this.rival.panelRight = RACE_PANEL.x + RACE_PANEL.w;
    const time = formatTime(this.mine.t);
    if (!room) return this.hud.raceResult('Finished', time, 'The connection was lost.', 'Enter  lobby      Esc  menu');
    const rivalSeat = room.you === 0 ? 1 : 0;
    const theirs = room.times[rivalSeat];
    if (!room.result) {
      if (this.unconfirmed && !this.confirmed) return this.hud.raceResult('No winner yet', time, "The server can't confirm your time.", 'Esc  leave');
      return this.hud.raceResult('Finished', time, theirs === null ? 'Your friend is still climbing...' : 'Checking times...', 'Esc  leave');
    }
    const { winner } = room.result;
    const title = winner === null ? 'No winner' : winner === 'draw' ? 'A draw!' : winner === room.you ? 'You win!' : 'Friend wins';
    const gap = winner === null ? "The server couldn't check both times." : theirs === null ? 'Your friend did not finish.' : `Friend ${formatTime(theirs)}      ${(Math.abs(this.mine.t - theirs) / 1000).toFixed(2)} s apart`;
    const next = room.rival === 'none' ? 'Enter  lobby' : room.ready[room.you] ? 'Waiting for your friend...' : room.ready[rivalSeat] ? 'Enter  accept the rematch' : 'Enter  rematch';
    this.hud.raceResult(title, time, gap, `${next}      Esc  leave`);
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
      return void this.scene.scene.restart({ race: this.client });
    }
    this.hud.status(this.client.reconnecting ? 'Connection lost. Reconnecting...' : room ? '' : LOST[this.client.problem ?? 'offline'] ?? LOST.offline!);
    if (room && room.rival !== 'none') this.rival.describe(room.rival === 'away' ? 'Friend (connection lost)' : 'Friend');
    if (this.mine) return this.showResults();
    if (room && room.startAt === null) {
      // Your friend left during the countdown, so the race is off.
      this.scene.scene.stop('Pause');
      return void this.scene.scene.start('Lobby', { client: this.client });
    }
    if (room?.rival === 'none' && !this.rivalLeft) {
      this.rivalLeft = true;
      this.rival.describe('Friend (left)');
      this.hud.flash('Your friend left. You can finish alone.');
    }
    if (room && room.times[room.you === 0 ? 1 : 0] !== null && !this.rivalDone) {
      this.rivalDone = true;
      this.hud.flash('Your friend finished!');
    }
  }
}
