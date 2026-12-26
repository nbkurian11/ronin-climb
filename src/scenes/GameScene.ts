import Phaser from 'phaser';
import { TUNING } from '../config/tuning';
import { Controls } from '../input/controls';
import { LEVEL_1, TILE } from '../levels/level1';
import { Oni } from '../objects/Oni';
import { Player } from '../objects/Player';
import { formatTime, loadBest, saveBest } from '../util/time';

const ROCK = 0;
const LEDGE = 1;

type Point = { x: number; y: number };

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private controls!: Controls;
  private enemies: Oni[] = [];
  private respawnPoint: Point = { x: 0, y: 0 };
  private won = false;
  private elapsedMs = 0;
  private deaths = 0;
  private timerText!: Phaser.GameObjects.Text;
  private deathText!: Phaser.GameObjects.Text;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private menuKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('Game');
  }

  // NOTE: create() runs again on every scene.restart(), but the constructor does NOT.
  // So all per-run state is reset here, not in field initialisers.
  create(): void {
    this.enemies = [];
    this.won = false;
    this.elapsedMs = 0;
    this.deaths = 0;

    const rows = LEVEL_1;
    const worldW = rows[0].length * TILE;
    const worldH = rows.length * TILE;
    const at = (c: number, r: number) => rows[r]?.[c] ?? '#';

    this.drawBackground(worldH);

    // --- Tilemap: turn the text grid into a 2D array of tile indexes ---
    const data = rows.map((row) => [...row].map((ch) => (ch === '#' ? ROCK : ch === '=' ? LEDGE : -1)));
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = map.addTilesetImage('tiles')!;
    const layer = map.createLayer(0, tileset, 0, 0)!;
    layer.setCollision([ROCK, LEDGE]);
    // One-way ledges: only the TOP face collides (left, right, up, down).
    layer.forEachTile((t) => {
      if (t.index === LEDGE) t.setCollision(false, false, true, false);
    });

    // --- Spawn everything else from the grid ---
    const spikes = this.physics.add.staticGroup();
    const lanterns = this.physics.add.staticGroup();
    const spikeArt = this.add.graphics();
    let finish: Phaser.GameObjects.Zone | undefined;

    rows.forEach((row, r) =>
      [...row].forEach((ch, c) => {
        const x = c * TILE + TILE / 2; // tile centre
        const floorY = (r + 1) * TILE; // bottom edge of the tile = the surface you stand on

        switch (ch) {
          case 'P':
            this.respawnPoint = { x, y: floorY - 24 };
            break;

          case '^': {
            spikeArt.fillStyle(0xd9d9e0);
            for (let i = 0; i < 3; i++) {
              const sx = c * TILE + i * 10.67;
              spikeArt.fillTriangle(sx, floorY, sx + 5.33, floorY - 14, sx + 10.67, floorY);
            }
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
            lantern.setData('lit', false);
            break;
          }

          case 'F':
            this.drawTorii(x, floorY);
            finish = this.add.zone(x, floorY - 40, 40, 80);
            this.physics.add.existing(finish, true);
            break;
        }
      }),
    );

    this.controls = new Controls(this);
    this.player = new Player(this, this.respawnPoint.x, this.respawnPoint.y);
    this.player.setDepth(4);

    // --- Collisions and triggers ---
    this.physics.add.collider(this.player, layer);
    this.physics.add.overlap(this.player, spikes, () => this.killPlayer());
    this.physics.add.overlap(this.player, lanterns, (_p, l) => {
      const lantern = l as Phaser.Physics.Arcade.Sprite;
      if (lantern.getData('lit')) return;
      lantern.setData('lit', true).setTexture('lantern_on');
      this.respawnPoint = { x: lantern.x, y: lantern.y - 6 };
      this.flash('Checkpoint');
    });
    if (finish) this.physics.add.overlap(this.player, finish, () => this.reachFinish());

    // --- World + camera ---
    this.physics.world.setBounds(0, 0, worldW, worldH);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldW, worldH);
    cam.startFollow(this.player, true, TUNING.cameraLerp, TUNING.cameraLerp);

    // --- HUD: scrollFactor(0) pins text to the screen instead of the world ---
    const hud = { fontSize: '22px', color: '#f3ead3', fontFamily: 'monospace' };
    this.timerText = this.add.text(16, 12, '0:00.00', hud).setScrollFactor(0).setDepth(10);
    this.deathText = this.add.text(16, 40, 'Deaths 0', { ...hud, fontSize: '16px' }).setScrollFactor(0).setDepth(10);
    this.add
      .text(this.scale.width - 16, 12, 'R restart   Esc menu', { ...hud, fontSize: '14px', color: '#8f8a7c' })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(10);

    const kb = this.input.keyboard!;
    this.restartKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.menuKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
  }

  update(_time: number, delta: number): void {
    // These work at any time, including on the win screen.
    if (Phaser.Input.Keyboard.JustDown(this.restartKey)) return void this.scene.restart();
    if (Phaser.Input.Keyboard.JustDown(this.menuKey)) return void this.scene.start('Menu');
    if (this.won) return;

    // The timer keeps running while you're dead: deaths cost time.
    this.elapsedMs += delta;
    this.timerText.setText(formatTime(this.elapsedMs));

    this.player.update(this.controls, delta);
    this.enemies.forEach((e) => e.update());

    // Order matters: check the sword BEFORE body contact, so a slash that
    // lands on the same frame you touch an oni counts as a kill, not a death.
    if (this.player.isSlashing) {
      const hb = this.player.slashHitbox;
      for (const oni of this.enemies) {
        if (oni.alive && Phaser.Geom.Intersects.RectangleToRectangle(hb, oni.getBounds())) {
          oni.slay();
          this.cameras.main.shake(70, 0.004);
        }
      }
      this.enemies = this.enemies.filter((e) => e.alive);
    }
    this.physics.overlap(this.player, this.enemies, () => this.killPlayer());
  }

  private killPlayer(): void {
    if (this.player.dead || this.won) return;
    this.player.die();
    this.deaths++;
    this.deathText.setText(`Deaths ${this.deaths}`);
    this.cameras.main.shake(140, 0.008);
    this.time.delayedCall(TUNING.respawnDelayMs, () => {
      this.player.respawn(this.respawnPoint.x, this.respawnPoint.y);
    });
  }

  private reachFinish(): void {
    if (this.won || this.player.dead) return;
    this.won = true;
    this.player.body.stop();
    this.player.body.setAllowGravity(false);

    const best = loadBest();
    const isNewBest = best === null || this.elapsedMs < best;
    if (isNewBest) saveBest(this.elapsedMs);

    const { width, height } = this.scale;
    const cx = width / 2;
    const ui = (obj: Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth) =>
      obj.setScrollFactor(0).setDepth(20);
    ui(this.add.rectangle(cx, height / 2, 460, 260, 0x0d0d12, 0.88));
    ui(this.add.text(cx, height / 2 - 85, 'SHRINE REACHED', { fontSize: '40px', color: '#ffcc55' }).setOrigin(0.5));
    ui(this.add.text(cx, height / 2 - 25, formatTime(this.elapsedMs), { fontSize: '44px', color: '#ffffff', fontFamily: 'monospace' }).setOrigin(0.5));
    const sub = isNewBest ? 'New best!' : `Best ${formatTime(best!)}`;
    ui(this.add.text(cx, height / 2 + 25, `${sub}    Deaths ${this.deaths}`, { fontSize: '20px', color: '#d8d4c8' }).setOrigin(0.5));
    ui(this.add.text(cx, height / 2 + 80, 'R  run again      Esc  menu', { fontSize: '18px', color: '#8f8a7c' }).setOrigin(0.5));
  }

  /** Briefly show a message in the middle-top of the screen. */
  private flash(message: string): void {
    const t = this.add
      .text(this.scale.width / 2, 90, message, { fontSize: '26px', color: '#ffcc55' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10);
    this.tweens.add({ targets: t, alpha: 0, y: 70, delay: 600, duration: 500, onComplete: () => t.destroy() });
  }

  private drawTorii(x: number, floorY: number): void {
    const g = this.add.graphics();
    g.fillStyle(0xc7372f);
    g.fillRect(x - 34, floorY - 84, 8, 84); // left post
    g.fillRect(x + 26, floorY - 84, 8, 84); // right post
    g.fillRect(x - 44, floorY - 92, 88, 9); // top beam (kasagi)
    g.fillRect(x - 36, floorY - 70, 72, 6); // lower beam (nuki)
    g.fillStyle(0x1b1b26);
    g.fillRect(x - 44, floorY - 95, 88, 3);
  }

  private drawBackground(worldH: number): void {
    this.add.circle(760, 110, 46, 0xf2e6c4).setScrollFactor(0); // moon stays put, behind mountains
    // Far mountains move slower than the camera (scrollFactor < 1) = parallax depth.
    // With scrollFactor f, an object appears at (y - f * cameraScrollY) on screen,
    // so we place the mountain base where it lines up with the screen bottom at the start.
    const f = 0.25;
    const viewH = this.scale.height;
    const base = viewH + f * (worldH - viewH);
    const g = this.add.graphics().setScrollFactor(f);
    g.fillStyle(0x2a2a3d);
    for (let i = 0; i < 6; i++) {
      const x = i * 260 - 100;
      g.fillTriangle(x, base, x + 200, base - 300 - (i % 3) * 90, x + 400, base);
    }
  }
}
