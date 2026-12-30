import Phaser from 'phaser';
import { css, PALETTE } from '../config/palette';
import { VIEW } from '../config/view';
import { TILE } from '../levels/level1';
import type { OtherRonin } from '../objects/OtherRonin';
import { formatTime } from '../util/time';
import { Digits } from './Digits';
import { panel } from './panel';
import { text } from './text';

const DEPTH = 100;
// Keep every HUD element at least this far from the screen edges, which is where
// the level's outer walls appear. Each element also sits on a dark panel.
const MARGIN = 48;

/** A UI object pinned to the screen: scrollFactor 0 ignores the camera. */
const pin = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(o: T) =>
  o.setScrollFactor(0).setDepth(DEPTH);

/** The race results panel: a little left of the middle, so the gate stays in view. */
export const RACE_PANEL = { x: 162, w: 500 };

/** Everything drawn on top of the game: timer, deaths, height marker, messages, win screen. */
export class Hud {
  private timer: Digits;
  private deaths: Phaser.GameObjects.Text;
  private otherDot: Phaser.GameObjects.Arc;
  private height: Phaser.GameObjects.Text;
  private dot: Phaser.GameObjects.Arc;
  private barTop: number;
  private barH: number;

  constructor(
    private scene: Phaser.Scene,
    private startY: number, // player's starting y (bottom of the climb)
    private goalY: number, // the goal's y (top of the climb)
  ) {
    const W = VIEW.w;
    const top = 16;

    // --- Left panel: timer, deaths, pause hint ---
    pin(panel(scene, MARGIN, top, 152, 80));
    this.timer = new Digits(scene, MARGIN + 10, top + 4, 'gold', pin);
    this.timer.show(formatTime(0));
    this.deaths = pin(text(scene, MARGIN + 10, top + 27, 'Deaths 0'));
    pin(text(scene, MARGIN + 10, top + 50, 'Esc to pause', 'stoneLight').setScale(0.85));

    // --- Right panel: height marker. A track with the goal at the top and you as a dot. ---
    const pw = 64;
    const ph = 156;
    const px = W - MARGIN - pw;
    const cx = px + pw / 2;
    pin(panel(scene, px, top, pw, ph));
    this.barTop = top + 22;
    this.barH = ph - 60;
    pin(scene.add.rectangle(cx, this.barTop + this.barH / 2, 4, this.barH, PALETTE.teal)); // track
    pin(scene.add.rectangle(cx, this.barTop - 4, 18, 4, PALETTE.gold)); // goal
    this.otherDot = pin(scene.add.circle(cx, this.barTop + this.barH, 4).setVisible(false));
    this.dot = pin(scene.add.circle(cx, this.barTop + this.barH, 5.5, PALETTE.scarf).setStrokeStyle(1.5, PALETTE.white));
    this.height = pin(text(scene, cx, top + ph - 32, '0 m').setOrigin(0.5, 0));
  }

  /** `other` is the ghost or the friend: a second, smaller dot on the height marker. */
  update(elapsedMs: number, playerY: number, other?: OtherRonin): void {
    this.timer.show(formatTime(elapsedMs));
    this.dot.y = this.barY(playerY);
    if (other) this.otherDot.setVisible(true).setFillStyle(other.dot.color, other.dot.alpha).setY(this.barY(other.y));
    const metersLeft = Math.max(0, Math.round((playerY - this.goalY) / TILE));
    this.height.setText(`${metersLeft} m`);
  }

  /** Where a height in the level sits on the height marker. */
  private barY(worldY: number): number {
    const climbed = Phaser.Math.Clamp((this.startY - worldY) / (this.startY - this.goalY), 0, 1);
    return this.barTop + this.barH * (1 - climbed);
  }

  setDeaths(n: number): void {
    this.deaths.setText(`Deaths ${n}`);
  }

  private big?: Phaser.GameObjects.Text;

  /** The big 3, 2, 1, Go! in the middle of the screen. */
  countdown(label: string, last: boolean): void {
    this.big?.destroy();
    const t = pin(text(this.scene, VIEW.w / 2, 170, label, 'gold', 'title').setOrigin(0.5).setScale(2).setStroke(css('ink'), 5));
    this.big = t;
    if (last) this.scene.tweens.add({ targets: t, alpha: 0, delay: 350, duration: 350, onComplete: () => t.destroy() });
  }

  private note?: Phaser.GameObjects.Text;

  /** A message that stays until it's changed. '' removes it. */
  status(message: string): void {
    this.note ??= pin(text(this.scene, VIEW.w / 2, 24, '', 'gold').setOrigin(0.5).setStroke(css('ink'), 5));
    this.note.setText(message);
  }

  /** Briefly show a message under the top of the screen. */
  flash(message: string): void {
    const W = VIEW.w;
    const t = pin(text(this.scene, W / 2, 110, message, 'gold').setOrigin(0.5));
    const box = pin(panel(this.scene, W / 2 - t.width / 2 - 12, 94, t.width + 24, 32)).setDepth(DEPTH - 1); // the sky is too bright for words alone
    const gone = () => (t.destroy(), box.destroy());
    this.scene.tweens.add({ targets: [t, box], alpha: 0, y: '-=14', delay: Math.max(600, message.length * 45), duration: 500, onComplete: gone });
  }

  private results: { box: Phaser.GameObjects.Image; lines: Phaser.GameObjects.Text[] } | undefined;

  /** The end of a race. Call it again to change the words. */
  raceResult(title: string, time: string, detail: string, keys: string): void {
    const s = this.scene;
    const y = (VIEW.h - 262) / 2;
    const cx = RACE_PANEL.x + RACE_PANEL.w / 2;
    this.results ??= {
      box: pin(panel(s, RACE_PANEL.x, y, RACE_PANEL.w, 262, 0.85)),
      lines: [
        text(s, cx, y + 16, '', 'gold', 'title'),
        text(s, cx, y + 90, '', 'moon', 'title'),
        text(s, cx, y + 170, ''),
        text(s, cx, y + 214, '', 'stoneLight'),
      ].map((t) => pin(t.setOrigin(0.5, 0))),
    };
    [title, time, detail, keys].forEach((words, i) => this.results!.lines[i].setText(words));
  }

  /** Returns the panel's right edge, so other things can keep clear of it. */
  showWin(elapsedMs: number, deaths: number, best: number | null, isNewBest: boolean, hasGhost: boolean): number {
    const s = this.scene;
    const H = VIEW.h;
    const w = 440;
    const h = 262;
    const x = 222; // a little left of the middle, so the gate stays in view
    const cx = x + w / 2;
    const y = (H - h) / 2;
    pin(panel(s, x, y, w, h, 0.85));
    pin(text(s, cx, y + 16, 'You reached', 'stoneLight').setOrigin(0.5, 0));
    pin(text(s, cx, y + 38, 'The Shrine', 'gold', 'title').setOrigin(0.5, 0));
    pin(text(s, cx, y + 108, formatTime(elapsedMs), 'moon', 'title').setOrigin(0.5, 0));
    const bestLine = isNewBest ? 'New best!' : `Best ${formatTime(best ?? 0)}`;
    pin(text(s, cx, y + 182, `${bestLine}      Deaths ${deaths}`, isNewBest ? 'gold' : 'moon').setOrigin(0.5, 0));
    pin(text(s, cx, y + 216, `R  ${hasGhost ? 'race your ghost' : 'run again'}      Esc  menu`, 'stoneLight').setOrigin(0.5, 0));
    return x + w;
  }
}
