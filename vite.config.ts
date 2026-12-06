import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({
  base: './',
  // figurines.html : page de validation des figurines (modèle 3D à côté de l'illustration).
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), figurines: resolve(__dirname, 'figurines.html') } } },
});
