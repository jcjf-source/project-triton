import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';

/** Include exactly the public files and hashed assets from this build. Older
 * tabs keep their release until they close, even if a new build goes live. */
function offlineRelease(): Plugin {
  return {
    name: 'triton-offline',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return;
      const source = readFileSync(resolve(import.meta.dirname, 'scripts/offline-worker.js'), 'utf8');
      const hash = createHash('sha256').update(source);
      const assets = readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(file => file.isFile() && file.name !== 'offline.js' && !file.name.endsWith('.map'))
        .map(file => resolve(file.parentPath, file.name).slice(resolve(dir).length + 1).split(sep).join('/'))
        .sort();
      for (const file of assets) hash.update(file).update(readFileSync(resolve(dir, file)));
      const worker = source.replace('__ASSETS__', JSON.stringify(assets)).replace('__REVISION__', hash.digest('hex').slice(0,16));
      writeFileSync(resolve(dir,'offline.js'), worker);
    },
  };
}

// GitHub Pages serves this repo from https://<user>.github.io/project-triton/,
// so production builds and previews use that sub-path. Dev works at /.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/project-triton/' : '/',
  plugins: [offlineRelease()],
  build: {
    rolldownOptions: {
      // Allow the browser to reuse the engine between game updates.
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three[\\/]build[\\/]three\.core\.js$/, priority: 2 },
            { name: 'three-renderer', test: /node_modules[\\/]three[\\/]/, priority: 1 },
          ],
        },
      },
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        sounds: resolve(import.meta.dirname, 'sounds.html'),
      },
    },
  },
}));
