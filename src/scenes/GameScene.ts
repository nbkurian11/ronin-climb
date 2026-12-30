import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { TUNING } from '../config/tuning';
import { Controls } from '../input/controls';
import { fit } from '../art/paint';
import { addTerrain } from '../art/terrain';
import { pixels, RES, useView, VIEW } from '../config/view';
import { PALETTE } from '../config/palette';
import { LEVEL_1, TILE } from '../levels/level1';
import { Oni } from '../objects/Oni';
import { OtherRonin } from '../objects/OtherRonin';
import { Player, PLAYER_EVENT } from '../objects/Player';
import { Hud } from '../ui/Hud';
import { Background } from '../world/Background';
import { Glide, STEP_MS, Steps } from '../world/steps';
import { loadBestRun, offerBestRun } from '../replay/bestRun';
import { Recorder } from '../replay/recording';
import type { Snapshot } from '../../shared/snapshot';
import type { RaceClient } from '../net/raceClient';
import { RaceMode } from './raceMode';
import { settings } from '../util/settings';
import { RunClock } from '../util/runClock';
import { loadBest, saveBest } from '../util/time';

const ROCK = 0;
const LEDGE = 1;

type Point = { x: number; y: number };

/** What other scenes pass in. Always pass it, even empty: Phaser reuses the last one otherwise. */
export interface GameData {
  race?: RaceClient;
}

export class GameScene extends Phaser.Scene {
  private race?: RaceMode;
  private waiting = false; // frozen until the countdown ends
  private player!: Player;
  private controls!: Controls;
  private enemies: Oni[] = [];
  private camLimit: Point = { x: 0, y: 0 };
  private respawnPoint: Point = { x: 0, y: 0 };
  private won = false;
  private clock = new RunClock(); // keeps going on the win screen, for the ghost
  private elapsedMs = 0; // your time: stops at the gate
  private deaths = 0;
  private hitStopMs = 0; // > 0 while the action is frozen after a kill
  private steps = new Steps();
  private glide = new Glide();
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;
  private recorder!: Recorder;
  private other?: OtherRonin; // your ghost, or your friend in a race
  private finishY = 0; // where you stand at the gate
  private hud!: Hud;
  private background!: Background;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private enterKey!: Phaser.Input.Keyboard.Key;
  private pauseKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('Game');
  }

  // NOTE: create() runs again on every scene.restart(), but the constructor does NOT.
  // So all per-run state is reset here, not in field initialisers.
  create({ race }: GameData): void {
    this.enemies = [];
    this.won = false;
    this.clock = new RunClock();
    this.elapsedMs = 0;
    this.deaths = 0;
    this.hitStopMs = 0;
    this.steps = new Steps();
    this.glide = new Glide();

    const rows = LEVEL_1;
    const worldW = rows[0].length * TILE;
    const worldH = rows.length * TILE;
    const at = (c: number, r: number) => rows[r]?.[c] ?? '#';

    useView(this);
    this.background = new Background(this, worldH);

    // --- Tilemap: turn the text grid into a 2D array of tile indexes.
    // It's invisible and only does collisions; addTerrain() shows the painted version. ---
    addTerrain(this);
    const data = rows.map((row) => [...row].map((ch) => (ch === '#' ? ROCK : ch === '=' ? LEDGE : -1)));
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = map.addTilesetImage('tiles')!;
    const layer = map.createLayer(0, tileset, 0, 0)!.setVisible(false);
    layer.setCollision([ROCK, LEDGE]);
    // One-way ledges: only the TOP face collides (left, right, up, down).
    layer.forEachTile((t) => {
      if (t.index === LEDGE) t.setCollision(false, false, true, false);
    });

    // --- Spawn everything else from the grid ---
    const spikes = this.physics.add.staticGroup();
    const lanterns = this.physics.add.staticGroup();
    let finish: Phaser.GameObjects.Zone | undefined;
    let goalY = 0;

    rows.forEach((row, r) =>
      [...row].forEach((ch, c) => {
        const x = c * TILE + TILE / 2; // tile centre
        const floorY = (r + 1) * TILE; // bottom edge of the tile = the surface you stand on

        switch (ch) {
          case 'P':
            this.respawnPoint = { x, y: floorY - 24 };
            break;

          case '^': {
            // Hitbox a bit smaller than the art, so near-misses feel fair.
            const zone = this.add.zone(x, floorY - 5, 24, 10);
            spikes.add(zone);
            break;
          }

          case 'E': {
            // Walk outward until there's a wall/spike ahead or no floor beneath.
            const walkable = (cc: number) => !'#^'.includes(at(cc, r)) && '#='.includes(at(cc, r + 1));
            let minC = c;
            let maxC = c;
            while (walkable(minC - 1)) minC--;
            while (walkable(maxC + 1)) maxC++;
            const oni = new Oni(this, x, floorY - 14, minC * TILE + 14, (maxC + 1) * TILE - 14);
            this.enemies.push(oni);
            break;
          }

          case 'C': {
            const lantern = lanterns.create(x, floorY - 18, 'lantern_off') as Phaser.Physics.Arcade.Sprite;
            fit(lantern).refreshBody(); // static bodies don't follow a size change by themselves
            lantern.setData('lit', false);
            break;
          }

          case 'F':
            fit(this.add.image(x, floorY - 50, 'halo')).setDepth(-1); // behind everything, so it never washes out an oni
            fit(this.add.image(x, floorY, 'torii').setOrigin(0.5, 1));
            finish = this.add.zone(x, floorY - 40, 40, 80);
            goalY = floorY - 24;
            this.finishY = floorY - 20;
            this.physics.add.existing(finish, true);
            break;
        }
      }),
    );

    this.controls = new Controls(this);
    this.player = new Player(this, this.respawnPoint.x, this.respawnPoint.y);
    this.player.setDepth(4);
    this.recorder = new Recorder();
    const bestRun = settings.ghost && !race ? loadBestRun() : undefined;
    this.other = bestRun && new OtherRonin(this, bestRun, 'ghost', 'Your best run');

    // --- Feedback: the player says what happened, the scene adds sound and dust ---
    this.dust = this.add.particles(0, 0, 'spark', {
      speedX: { min: -70, max: 70 },
      speedY: { min: -50, max: -5 },
      lifespan: 260,
      scale: { start: 1.1, end: 0 },
      tint: PALETTE.snow,
      emitting: false,
    });
    const puff = (count: number) => this.dust.emitParticleAt(this.player.x, this.player.body.bottom, count);
    this.player.on(PLAYER_EVENT.jump, () => (sfx.jump(), puff(4)));
    this.player.on(PLAYER_EVENT.land, () => (sfx.land(), puff(8)));
    this.player.on(PLAYER_EVENT.slash, () => sfx.slash());

    // --- Collisions and triggers ---
    this.physics.add.collider(this.player, layer);
    this.physics.add.overlap(this.player, spikes, () => this.killPlayer());
    this.physics.add.overlap(this.player, lanterns, (_p, l) => {
      const lantern = l as Phaser.Physics.Arcade.Sprite;
      if (lantern.getData('lit')) return;
      lantern.setData('lit', true).setTexture('lantern_on');
      const glow = this.add.image(lantern.x, lantern.y - 3, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.9);
      this.tweens.add({ targets: fit(glow), alpha: 0.6, duration: 900, ease: 'Sine.inOut', yoyo: true, repeat: -1 });
      // Only ever move the respawn point UP: lighting a lantern you skipped earlier
      // must not cost you a higher checkpoint.
      if (lantern.y - 6 < this.respawnPoint.y) this.respawnPoint = { x: lantern.x, y: lantern.y - 6 };
      sfx.checkpoint();
      this.hud.flash('Checkpoint');
    });
    if (finish) this.physics.add.overlap(this.player, finish, () => this.reachFinish());

    // --- World + camera ---
    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.camLimit = { x: worldW - VIEW.w, y: worldH - VIEW.h };
    this.moveCamera(Infinity); // start on the player
    const follow = (_time: number, delta: number) => {
      if (!this.won && !this.waiting) {
        this.recorder.add(this.snapshot());
        this.race?.moved(this.snapshot());
      }
      this.moveCamera(delta);
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, follow); // after update() has moved the player
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.POST_UPDATE, follow));

    this.hud = new Hud(this, this.respawnPoint.y, goalY);

    this.race = race && new RaceMode(this, race, this.hud);
    this.waiting = this.race !== undefined;
    if (this.race) this.other = this.race.rival;

    const kb = this.input.keyboard!;
    this.restartKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.enterKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.pauseKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    // Keys released while paused never send their 'up' event to this scene,
    // so forget all key states when we come back.
    const forgetKeys = () => kb.resetKeys();
    this.events.on('resume', forgetKeys);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off('resume', forgetKeys));

    // Nothing moves while the game is paused or its tab is hidden, so that time doesn't count.
    const stopClock = () => this.clock.stop();
    this.events.on(Phaser.Scenes.Events.PAUSE, stopClock);
    this.game.events.on(Phaser.Core.Events.HIDDEN, stopClock);
    this.game.events.on(Phaser.Core.Events.VISIBLE, stopClock); // in case one more frame ran after hiding
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.PAUSE, stopClock);
      this.game.events.off(Phaser.Core.Events.HIDDEN, stopClock);
      this.game.events.off(Phaser.Core.Events.VISIBLE, stopClock);
    });
  }

  /** @param time the real clock when this frame started */
  update(time: number, delta: number): void {
    this.background.update(delta);
    if (this.race) {
      this.race.frameAt = time;
      this.controls.enabled = !this.scene.isActive('Pause');
    }
    // These work at any time, including on the win screen.
    if (Phaser.Input.Keyboard.JustDown(this.restartKey) && !this.race) return void this.scene.restart();
    if (Phaser.Input.Keyboard.JustDown(this.pauseKey) && this.controls.enabled) {
      if (this.race && this.won) return this.race.leave();
      if (this.race) return void this.scene.launch('Pause', { race: this.race }); // a race can't be paused
      if (this.won) return void this.scene.start('Menu');
      this.scene.launch('Pause', {}); // run the pause screen on top...
      this.scene.pause(); // ...and freeze this scene (physics, timers, update)
      return;
    }
    if (this.race && this.waiting) {
      this.race.countDown();
      if (this.race.time < 0) return;
      this.waiting = false;
    }
    // One clock for the timer, the movement and the ghost, so they can't drift apart.
    const passed = this.race ? delta : this.clock.tick(time);
    this.other?.show(this.race ? this.race.time : this.clock.ms);
    if (this.won) {
      if (this.race && Phaser.Input.Keyboard.JustDown(this.enterKey)) this.race.rematch();
      this.move(passed); // he may still be in the air, and the oni keep patrolling
      return;
    }

    // The timer keeps running while you're dead: deaths cost time.
    this.elapsedMs = this.race ? this.race.time : this.clock.ms;
    this.move(passed);
    if (!this.won) this.hud.update(this.elapsedMs, this.player.y, this.other);
  }

  /**
   * Move everything by one frame's worth of steps. Each step reads the keys and THEN moves, so
   * a key press shows in the very next picture.
   */
  private move(deltaMs: number): void {
    this.glide.restore();
    const count = this.steps.advance(deltaMs);
    for (let i = 0; i < count; i++) {
      this.glide.mark([this.player, ...this.enemies]);
      this.step();
    }
    this.glide.show(this.steps.part, count > 0);
  }

  private step(): void {
    // Hit stop: freeze the action for a moment after a kill, so the cut has weight.
    if (this.hitStopMs > 0) {
      this.hitStopMs -= STEP_MS;
      return;
    }

    this.enemies.forEach((e) => e.update());
    if (!this.won) this.act();
    if (this.hitStopMs > 0) return;
    this.physics.world.update(0, STEP_MS);
    this.physics.world.postUpdate(); // moves the pictures to where physics put the bodies
  }

  /** The player's part of a step. */
  private act(): void {
    this.player.update(this.controls, STEP_MS);

    // Order matters: check the sword BEFORE body contact, so a slash that
    // lands on the same frame you touch an oni counts as a kill, not a death.
    if (this.player.isSlashing) {
      const hb = this.player.slashHitbox;
      for (const oni of this.enemies) {
        if (oni.alive && Phaser.Geom.Intersects.RectangleToRectangle(hb, oni.cutArea)) {
          oni.slay(this.player.facing);
          sfx.kill();
          this.shake(70, 0.004);
          this.hitStopMs = TUNING.hitStopMs;
        }
      }
      this.enemies = this.enemies.filter((e) => e.alive);
    }
    this.physics.overlap(this.player, this.enemies, () => this.killPlayer());
  }

  private killPlayer(): void {
    if (this.player.dead || this.won) return;
    this.player.die();
    sfx.die();
    this.deaths++;
    this.hud.setDeaths(this.deaths);
    this.shake(140, 0.008);
    // Timed by a tween, like the death fade, so the two can't drift apart and leave him invisible.
    this.tweens.addCounter({
      duration: TUNING.respawnDelayMs,
      onComplete: () => this.player.respawn(this.respawnPoint.x, this.respawnPoint.y),
    });
  }

  private reachFinish(): void {
    if (this.won || this.player.dead) return;
    this.won = true;
    this.player.rest();
    sfx.win();
    if (this.race) {
      // Rounded as it's sent, so every place shows the same time.
      this.elapsedMs = Math.round(this.race.time);
      this.hud.update(this.elapsedMs, this.player.y, this.other);
      return this.race.finished({ ...this.snapshot(), y: this.finishY }); // kept apart from your own best times
    }

    const best = loadBest();
    const isNewBest = best === null || this.elapsedMs < best;
    const run = this.recorder.finish({ ...this.snapshot(), y: this.finishY }); // on the ground, even if you jumped in
    if (run) offerBestRun(run);
    if (isNewBest) saveBest(this.elapsedMs);

    this.hud.update(this.elapsedMs, this.player.y);
    const panelRight = this.hud.showWin(this.elapsedMs, this.deaths, best, isNewBest, settings.ghost && loadBestRun() !== undefined);
    if (this.other) this.other.panelRight = panelRight;
  }

  /** Camera shake that respects the player's Shake setting. */
  private shake(durationMs: number, intensity: number): void {
    // Phaser shakes further on a bigger canvas. Undo that, so it looks the same on every screen.
    if (settings.shake) this.cameras.main.shake(durationMs, (intensity * RES) / pixels.scale);
  }

  private snapshot(): Snapshot {
    const { x, y, facing, pose } = this.player;
    return { t: this.elapsedMs, x, y, facing, pose };
  }

  /** Glide toward the player, looking a bit above them, without showing past the level's edges. */
  private moveCamera(deltaMs: number): void {
    const cam = this.cameras.main;
    const x = Phaser.Math.Clamp(this.player.x - VIEW.w / 2, 0, this.camLimit.x);
    const y = Phaser.Math.Clamp(this.player.y - VIEW.h / 2 - TUNING.cameraLookUp, 0, this.camLimit.y);
    // cameraLerp is "per frame at 60 fps"; this makes it feel the same at any frame rate.
    const t = 1 - (1 - TUNING.cameraLerp) ** ((deltaMs * 60) / 1000);
    cam.setScroll(cam.scrollX + (x - cam.scrollX) * t, cam.scrollY + (y - cam.scrollY) * t);
  }
}
