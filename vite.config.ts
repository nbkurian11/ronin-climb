import { defineConfig } from 'vite';

export default defineConfig({
  // './' makes every asset path relative, so the built game works at
  // https://<user>.github.io/<repo>/ no matter what the repo is called.
  base: './',
  build: {
    // Phaser alone is ~1.5 MB minified; that's expected, so don't warn about it.
    chunkSizeWarningLimit: 2000,
  },
});
