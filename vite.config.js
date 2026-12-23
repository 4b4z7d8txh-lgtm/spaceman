import { defineConfig } from 'vite';
import { offline } from './tools/offline.js';

export default defineConfig({
  // Relative URLs, so the build runs from any folder or static host.
  base: './',
  plugins: [offline()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
        }
      }
    }
  },
  worker: { format: 'es' }
});
