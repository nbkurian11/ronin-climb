import Phaser from 'phaser';
import { createCloudsArt } from '../art/clouds';
import { createFieldArt } from '../art/field';
import { createOniArt } from '../art/oni';
import { createPropArt } from '../art/props';
import { createRoninArt } from '../art/ronin';
import { createRoofsArt } from '../art/roofs';
import { createTerrainArt } from '../art/terrain';
import { raceServerUrl, roomFromLink } from '../net/serverUrl';

/** Pictures per draw. Every WebGL device can do at least 8. */
export const MAX_TEXTURES = 8;

// Paints all the art once, as textures (see src/art/).
// Doing it here (not in GameScene) means restarting the level doesn't repaint it.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    createRoofsArt(this);
    createCloudsArt(this);
    createFieldArt(this);
    createTerrainArt(this);
    createPropArt(this);
    createRoninArt(this);
    createOniArt(this);
    this.warmUp();
  }

  /**
   * Phaser prepares a shader the first time it's needed, which freezes the game for about 30 ms,
   * and it needs a different one for each number of pictures drawn together. So the first jump,
   * the first kill and the first rooftop each stuttered. Drawing every kind once here, behind
   * the loading message, gets that over with.
   */
  private warmUp(): void {
    const pictures = this.textures.getTextureKeys();
    for (let count = 1; count <= MAX_TEXTURES; count++)
      for (const key of pictures.slice(0, count))
        // Changing the blend mode ends the group.
        this.add.image(0, 0, key).setScale(0.01).setBlendMode(count % 2 ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    this.add.rectangle(0, 0, 1, 1, 0);
    this.add.circle(0, 0, 1, 0).setStrokeStyle(1, 0);
  }

  private frames = 0;

  update(): void {
    if (this.frames++ < 1) return; // the first update comes before anything has been drawn
    // Textures are ready; move on to the start screen, or straight to the room in a race link.
    document.getElementById('loading')?.remove();
    this.scene.start(roomFromLink() && raceServerUrl() ? 'Lobby' : 'Menu', {});
  }
}
