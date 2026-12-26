import Phaser from 'phaser';
import { TUNING } from '../config/tuning';
import { Controls } from '../input/controls';
import { LEVEL_1, TILE } from '../levels/level1';
import { Player } from '../objects/Player';

const ROCK = 0;
const LEDGE = 1;

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private controls!: Controls;

  constructor() {
    super('Game');
  }

  create(): void {
    const rows = LEVEL_1;
    const worldW = rows[0].length * TILE;
    const worldH = rows.length * TILE;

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

    // --- Spawn objects from the grid ---
    let spawn = { x: 64, y: 64 };
    rows.forEach((row, r) =>
      [...row].forEach((ch, c) => {
        const x = c * TILE + TILE / 2;
        const y = r * TILE + TILE / 2;
        if (ch === 'P') spawn = { x, y: y - 4 };
      }),
    );

    this.controls = new Controls(this);
    this.player = new Player(this, spawn.x, spawn.y);
    this.physics.add.collider(this.player, layer);

    // --- World + camera ---
    this.physics.world.setBounds(0, 0, worldW, worldH);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldW, worldH);
    cam.startFollow(this.player, true, TUNING.cameraLerp, TUNING.cameraLerp);
  }

  update(_time: number, delta: number): void {
    this.player.update(this.controls, delta);
  }

  private drawBackground(worldH: number): void {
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
    this.add.circle(760, 110, 46, 0xf2e6c4).setScrollFactor(0); // moon stays put
  }
}
