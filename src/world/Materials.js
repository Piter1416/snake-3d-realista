// Materiales PBR y texturas procedurales (sin descargas: ruido tileable + normal map).
import * as THREE from 'three';

// Escalas de luz para pasar de los valores "toon" originales a iluminación física
export const LIGHT = { sun: 2.4, hemi: 0.9, env: 0.6 };

const envMats = new Set();
let envNow = LIGHT.env;   // intensidad actual de entorno (la fija el mapa)

/** Ajusta la intensidad del entorno (IBL) en todos los materiales registrados. */
export function setEnvIntensity(v, remember = true) {
  if (remember) envNow = v;
  envMats.forEach(m => { m.envMapIntensity = v; });
}

export function stdMat(params) {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: envNow, ...params });
  envMats.add(m);
  return m;
}

export function physMat(params) {
  const m = new THREE.MeshPhysicalMaterial({ envMapIntensity: envNow, ...params });
  envMats.add(m);
  return m;
}

export function disposeMat(m) {
  envMats.delete(m);
  m.dispose();
}

// ── Ruido ─────────────────────────────────────────────
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Altura fractal tileable (value noise con retícula periódica). */
function makeHeight(size, octaves, basePeriod, seed) {
  const rnd = mulberry32(seed);
  const h = new Float32Array(size * size);
  let amp = 1, total = 0, period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    const lat = new Float32Array(period * period);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * period, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * period, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
        const a = lat[y0 % period * period + x0 % period], b = lat[y0 % period * period + x1];
        const c = lat[y1 * period + x0 % period], d = lat[y1 * period + x1];
        h[y * size + x] += amp * ((a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy);
      }
    }
    total += amp; amp *= 0.5; period *= 2;
  }
  for (let i = 0; i < h.length; i++) h[i] /= total;
  return h;
}

/**
 * Genera { map, normalMap } tileables.
 * map es casi blanco (se multiplica por el color del tema); normalMap da el relieve.
 */
export function makeNoiseTextures({ size = 256, octaves = 4, period = 4, seed = 1, strength = 3, repeat = 4, contrast = 0.25 } = {}) {
  return texturesFromHeight(makeHeight(size, octaves, period, seed), size, { strength, repeat, contrast });
}

/** Normal map de escamas solapadas (filas desplazadas). Tileable si cells es par. */
export function makeScaleTextures({ size = 128, cells = 8, strength = 3 } = {}) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells, row = Math.floor(fy), v = fy - row - 0.5;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells + (row % 2 ? 0.5 : 0);
      const u = fx - Math.floor(fx) - 0.5;
      const d = Math.hypot(u, v * 0.9);
      h[y * size + x] = Math.max(0, 1 - d * 1.7) + v * 0.15;
    }
  }
  return texturesFromHeight(h, size, { strength, repeat: 1, contrast: 0.1 });
}

function texturesFromHeight(h, size, { strength, repeat, contrast }) {
  const colorCv = document.createElement('canvas');
  const normalCv = document.createElement('canvas');
  colorCv.width = colorCv.height = normalCv.width = normalCv.height = size;
  const cc = colorCv.getContext('2d'), nc = normalCv.getContext('2d');
  const ci = cc.createImageData(size, size), ni = nc.createImageData(size, size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const g = Math.round(255 * (1 - contrast + contrast * h[y * size + x] * 1.4));
      ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = Math.min(255, g); ci.data[i + 3] = 255;
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength * 8;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength * 8;
      const len = Math.hypot(dx, dy, 1);
      ni.data[i] = Math.round((-dx / len * 0.5 + 0.5) * 255);
      ni.data[i + 1] = Math.round((dy / len * 0.5 + 0.5) * 255);
      ni.data[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
      ni.data[i + 3] = 255;
    }
  }
  cc.putImageData(ci, 0, 0); nc.putImageData(ni, 0, 0);

  const map = new THREE.CanvasTexture(colorCv);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(normalCv);
  for (const t of [map, normalMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 4;
  }
  return { map, normalMap };
}

// Textura de detalle compartida (grano + relieve) para vegetación, rocas, presas y fauna:
// se multiplica por el color por vértice y rompe el aspecto "plástico liso".
let _detail = null;
export function detailMat(params = {}) {
  if (!_detail) _detail = makeNoiseTextures({ seed: 11, octaves: 5, period: 8, strength: 2.4, repeat: 2, contrast: 0.45 });
  return stdMat({ vertexColors: true, roughness: 0.85, metalness: 0, map: _detail.map, normalMap: _detail.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), ...params });
}
