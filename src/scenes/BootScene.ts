import Phaser from 'phaser';
import { createBackgroundArt } from '../art/background';
import { createOniArt } from '../art/oni';
import { createPropArt } from '../art/props';
import { createRoninArt } from '../art/ronin';
import { createTerrainArt } from '../art/terrain';
import { createWaterfallArt } from '../art/waterfall';
import { raceServerUrl, roomFromLink } from '../net/serverUrl';

// Paints all the art once, as textures (see src/art/).
// Doing it here (not in GameScene) means restarting the level doesn't repaint it.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    createBackgroundArt(this);
    createWaterfallArt(this);
    createTerrainArt(this);
    createPropArt(this);
    createRoninArt(this);
    createOniArt(this);
  }

  update(): void {
    // Textures are ready; move on to the start screen, or straight to the room in a race link.
    document.getElementById('loading')?.remove();
    this.scene.start(roomFromLink() && raceServerUrl() ? 'Lobby' : 'Menu', {});
  }
}
