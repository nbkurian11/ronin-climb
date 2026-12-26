import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves the game from https://nbkurian11.github.io/ronin-climb/,
  // so this must match the repo name. Change it if the repo is ever renamed.
  base: '/ronin-climb/',
  build: {
    // Phaser alone is ~1.5 MB minified; that's expected, so don't warn about it.
    chunkSizeWarningLimit: 2000,
  },
});
