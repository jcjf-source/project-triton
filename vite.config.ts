import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// GitHub Pages serves this repo from https://<user>.github.io/project-triton/,
// so production builds use that sub-path. Dev and preview still work at /.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/project-triton/' : '/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        sounds: resolve(import.meta.dirname, 'sounds.html'),
      },
    },
  },
}));
