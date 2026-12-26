import Phaser from 'phaser';
import { PALETTE, PX } from '../config/palette';
import { TILE } from '../levels/level1';
import { formatTime } from '../util/time';
import { pixelText } from './font';
import { panel } from './panel';

const DEPTH = 100;
// Keep every HUD element at least this far from the screen edges, which is where
// the level's outer walls appear. Each element also sits on a dark panel.
const MARGIN = 48;

/** A UI object pinned to the screen: scrollFactor 0 ignores the camera. */
const pin = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(o: T) =>
  o.setScrollFactor(0).setDepth(DEPTH);

/** Everything drawn on top of the game: timer, deaths, height marker, messages, win screen. */
export class Hud {
  private timer: Phaser.GameObjects.BitmapText;
  private deaths: Phaser.GameObjects.BitmapText;
  private height: Phaser.GameObjects.BitmapText;
  private dot: Phaser.GameObjects.Rectangle;
  private barTop: number;
  private barH: number;

  constructor(
    private scene: Phaser.Scene,
    private startY: number, // player's starting y (bottom of the climb)
    private goalY: number, // the goal's y (top of the climb)
  ) {
    const W = scene.scale.width;
    const top = 16;

    // --- Left panel: timer, deaths, pause hint ---
    pin(panel(scene, MARGIN, top, 152, 76));
    this.timer = pin(pixelText(scene, MARGIN + 12, top + 10, '0:00.00', 'gold'));
    this.deaths = pin(pixelText(scene, MARGIN + 12, top + 32, 'DEATHS 0'));
    pin(pixelText(scene, MARGIN + 12, top + 54, 'ESC PAUSE', 'stoneLight'));

    // --- Right panel: height marker. A track with the goal at the top and you as a dot. ---
    const pw = 64;
    const ph = 156;
    const px = W - MARGIN - pw;
    const cx = px + pw / 2;
    pin(panel(scene, px, top, pw, ph));
    this.barTop = top + 22;
    this.barH = ph - 60;
    pin(scene.add.rectangle(cx, this.barTop - 6, 7 * PX, 2 * PX, PALETTE.gold)); // goal tick
    pin(scene.add.rectangle(cx, this.barTop + this.barH / 2, PX * 2, this.barH, PALETTE.haze)); // track
    this.dot = pin(scene.add.rectangle(cx, this.barTop + this.barH, 4 * PX, 4 * PX, PALETTE.moon));
    this.height = pin(pixelText(scene, cx, top + ph - 26, '^ 0M', 'moon').setOrigin(0.5, 0));
  }

  update(elapsedMs: number, playerY: number): void {
    this.timer.setText(formatTime(elapsedMs));
    const climbed = Phaser.Math.Clamp((this.startY - playerY) / (this.startY - this.goalY), 0, 1);
    this.dot.y = this.barTop + this.barH * (1 - climbed);
    const metersLeft = Math.max(0, Math.round((playerY - this.goalY) / TILE));
    this.height.setText(`^ ${metersLeft}M`);
  }

  setDeaths(n: number): void {
    this.deaths.setText(`DEATHS ${n}`);
  }

  /** Briefly show a message under the top of the screen. */
  flash(message: string): void {
    const W = this.scene.scale.width;
    const t = pin(pixelText(this.scene, W / 2, 110, message, 'gold').setOrigin(0.5));
    this.scene.tweens.add({ targets: t, alpha: 0, y: 96, delay: 600, duration: 500, onComplete: () => t.destroy() });
  }

  showWin(elapsedMs: number, deaths: number, best: number | null, isNewBest: boolean): void {
    const s = this.scene;
    const { width: W, height: H } = s.scale;
    const w = 440;
    const h = 252;
    const x = (W - w) / 2;
    const y = (H - h) / 2;
    pin(panel(s, x, y, w, h, 0.92));
    pin(pixelText(s, W / 2, y + 22, 'YOU REACHED', 'stoneLight').setOrigin(0.5, 0));
    pin(pixelText(s, W / 2, y + 44, 'THE SHRINE', 'gold', 3).setOrigin(0.5, 0));
    pin(pixelText(s, W / 2, y + 108, formatTime(elapsedMs), 'moon', 3).setOrigin(0.5, 0));
    const bestLine = isNewBest ? 'NEW BEST!' : `BEST ${formatTime(best ?? 0)}`;
    pin(pixelText(s, W / 2, y + 176, `${bestLine}   DEATHS ${deaths}`, isNewBest ? 'gold' : 'moon').setOrigin(0.5, 0));
    pin(pixelText(s, W / 2, y + 212, 'R RUN AGAIN   ESC MENU', 'stoneLight').setOrigin(0.5, 0));
  }
}
