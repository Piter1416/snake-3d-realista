import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';

// Versión visible en el menú: commit corto + fecha (sirve para comprobar que el navegador no muestra una copia en caché)
let sha = 'dev';
try { sha = execSync('git rev-parse --short HEAD').toString().trim(); } catch { /* sin git (p. ej. en CI sin historial) */ }
const stamp = `${process.env.GITHUB_SHA?.slice(0, 7) || sha} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;

// base './' para que funcione en GitHub Pages (rutas relativas)
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(stamp) },
  build: { outDir: 'dist', chunkSizeWarningLimit: 900 },
});
