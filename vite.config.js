import { defineConfig } from 'vite';

// base './' para que funcione en GitHub Pages (rutas relativas)
export default defineConfig({
  base: './',
  build: { outDir: 'dist', chunkSizeWarningLimit: 900 },
});
