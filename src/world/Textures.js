// Texturas procedurales realistas (sin descargas): césped, arena con ondulaciones, nieve, roca agrietada,
// grava, tierra, basalto, sillares de piedra, mármol, corteza y normal de agua.
// Cada una devuelve { map (albedo con variación de tono), normalMap } tileables.
import * as THREE from 'three';
import { makeHeight, mulberry32, stdMat } from './Materials.js';

const sstep = t => t * t * (3 - 2 * t);
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Ruido de valor tileable de un solo nivel con retícula px × py (permite estirarlo en un eje). */
function grid(S, px, py, seed) {
  const r = mulberry32(seed), lat = new Float32Array(px * py), out = new Float32Array(S * S);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  for (let y = 0; y < S; y++) {
    const fy = y / S * py, y0 = Math.floor(fy), ty = sstep(fy - y0), y1 = (y0 + 1) % py;
    for (let x = 0; x < S; x++) {
      const fx = x / S * px, x0 = Math.floor(fx), tx = sstep(fx - x0), x1 = (x0 + 1) % px;
      const a = lat[y0 * px + x0], b = lat[y0 * px + x1], c = lat[y1 * px + x0], d = lat[y1 * px + x1];
      out[y * S + x] = a + (b - a) * tx + (c - a + (d - c - b + a) * tx) * ty;
    }
  }
  return out;
}

/** Voronoi tileable: distancias al punto más cercano (f1) y al segundo (f2) + valor aleatorio de la celda. */
function voronoi(S, n, seed) {
  const r = mulberry32(seed), px = new Float32Array(n * n), py = new Float32Array(n * n), val = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { px[i] = r(); py[i] = r(); val[i] = r(); }
  const f1 = new Float32Array(S * S), f2 = new Float32Array(S * S), id = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const fy = y / S * n, cy = Math.floor(fy);
    for (let x = 0; x < S; x++) {
      const fx = x / S * n, cx = Math.floor(fx);
      let d1 = 9, d2 = 9, v = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const ci = ((cx + i) % n + n) % n, cj = ((cy + j) % n + n) % n, k = cj * n + ci;
        const dx = cx + i + px[k] - fx, dy = cy + j + py[k] - fy, d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; v = val[k]; } else if (d < d2) d2 = d;
      }
      const o = y * S + x; f1[o] = Math.sqrt(d1); f2[o] = Math.sqrt(d2); id[o] = v;
    }
  }
  return { f1, f2, id };
}

/** Convierte altura + color (arrays 0–1) en CanvasTextures de albedo y normal. */
function bake(S, h, R, G, B, { strength = 3, repeat = 1, aniso = 8 } = {}) {
  const cc = document.createElement('canvas'), nc = document.createElement('canvas');
  cc.width = cc.height = nc.width = nc.height = S;
  const cx = cc.getContext('2d'), nx = nc.getContext('2d'), ci = cx.createImageData(S, S), ni = nx.createImageData(S, S);
  const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = y * S + x, i = o * 4;
    ci.data[i] = clamp01(R[o]) * 255; ci.data[i + 1] = clamp01(G[o]) * 255; ci.data[i + 2] = clamp01(B[o]) * 255; ci.data[i + 3] = 255;
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength * 8, dy = (at(x, y + 1) - at(x, y - 1)) * strength * 8, len = Math.hypot(dx, dy, 1);
    ni.data[i] = (-dx / len * 0.5 + 0.5) * 255; ni.data[i + 1] = (dy / len * 0.5 + 0.5) * 255; ni.data[i + 2] = (1 / len * 0.5 + 0.5) * 255; ni.data[i + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); nx.putImageData(ni, 0, 0);
  const map = new THREE.CanvasTexture(cc); map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(nc);
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = aniso; }
  return { map, normalMap };
}

const arr = S => new Float32Array(S * S);

// ── Generadores por tipo de superficie ──────────────────
const GEN = {
  grass(S, seed = 1, dry = false) {
    const fine = grid(S, S / 3 | 0, S / 3 | 0, seed), mid = grid(S, 48, 48, seed + 1), patch = makeHeight(S, 3, 3, seed + 2), tone = makeHeight(S, 2, 5, seed + 3);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let i = 0; i < S * S; i++) {
      const b = 0.5 + 0.5 * (0.5 * fine[i] + 0.3 * mid[i] + 0.2 * patch[i]);
      const gap = fine[i] < 0.2 ? 0.7 : 1;                 // huecos oscuros entre mechones
      const t = tone[i];
      if (dry) { R[i] = b * (1.1 + 0.2 * t); G[i] = b * (0.95 + 0.1 * t); B[i] = b * (0.62 + 0.1 * (1 - t)); }   // paja y tierra
      else { R[i] = b * gap * (0.86 + 0.26 * t); G[i] = b * gap * (0.97 + 0.05 * (1 - t)); B[i] = b * gap * (0.78 + 0.14 * (1 - t)); }
      h[i] = fine[i] * 0.6 + mid[i] * 0.4;
    }
    return bake(S, h, R, G, B, { strength: 2.4 });
  },
  dry: (S, seed = 2) => GEN.grass(S, seed, true),        // hierba seca de sabana: más paja y tierra a la vista
  /** Grano fino neutro para vegetación, rocas, fauna y presas (se multiplica por el color por vértice). */
  grain(S, seed = 15) {
    const det = makeHeight(S, 6, 8, seed), fine = grid(S, S / 2 | 0, S / 2 | 0, seed + 1), low = makeHeight(S, 2, 3, seed + 2);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let i = 0; i < S * S; i++) {
      const b = 0.66 + 0.22 * det[i] + 0.1 * fine[i] + 0.06 * low[i];
      R[i] = b * (0.98 + 0.05 * low[i]); G[i] = b; B[i] = b * (1.02 - 0.05 * low[i]);
      h[i] = det[i] * 0.6 + fine[i] * 0.4;
    }
    return bake(S, h, R, G, B, { strength: 2.4, repeat: 2 });
  },
  sand(S, seed = 3) {
    const warp = makeHeight(S, 3, 3, seed), grain = grid(S, S / 2 | 0, S / 2 | 0, seed + 1), big = makeHeight(S, 4, 4, seed + 2);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const rip = Math.sin((y / S * 8 + warp[i] * 4) * Math.PI * 2) * 0.5 + 0.5;       // ondulaciones de viento
      const rip2 = Math.sin((x / S * 4 + warp[(i + S * 37) % (S * S)] * 3) * Math.PI * 2) * 0.5 + 0.5;
      const b = 0.82 + 0.05 * rip + 0.025 * rip2 + 0.09 * grain[i] - 0.04 * big[i];
      R[i] = b * 1.03; G[i] = b; B[i] = b * (0.9 + 0.06 * big[i]);
      h[i] = rip * 0.4 + rip2 * 0.1 + grain[i] * 0.25 + big[i] * 0.25;
    }
    return bake(S, h, R, G, B, { strength: 1.3 });
  },
  snow(S, seed = 4) {
    const low = makeHeight(S, 5, 3, seed), fine = grid(S, S / 2 | 0, S / 2 | 0, seed + 1);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let i = 0; i < S * S; i++) {
      const spark = fine[i] > 0.94 ? 1.08 : 1;                                   // destellos de cristales
      const b = (0.86 + 0.12 * low[i]) * spark;
      R[i] = b * (0.95 + 0.05 * low[i]); G[i] = b * 0.98; B[i] = b * (1.04 - 0.04 * low[i]);
      h[i] = low[i] * 0.8 + fine[i] * 0.12;
    }
    return bake(S, h, R, G, B, { strength: 1.8 });
  },
  rock(S, seed = 5) {
    const v = voronoi(S, 7, seed), det = makeHeight(S, 5, 8, seed + 1), strata = makeHeight(S, 3, 3, seed + 2);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let i = 0; i < S * S; i++) {
      const edge = v.f2[i] - v.f1[i], crack = edge < 0.06 ? 0.4 + edge * 8 : 1;   // grietas entre bloques
      const b = (0.55 + 0.3 * v.id[i]) * (0.72 + 0.28 * det[i]) * crack * (0.92 + 0.08 * strata[i]);
      R[i] = b * (1 + 0.04 * v.id[i]); G[i] = b; B[i] = b * (0.95 - 0.05 * v.id[i]);
      h[i] = clamp01(edge * 3) * 0.6 + det[i] * 0.4;
    }
    return bake(S, h, R, G, B, { strength: 3.2 });
  },
  gravel(S, seed = 6) {
    const v = voronoi(S, 26, seed), det = makeHeight(S, 4, 12, seed + 1);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let i = 0; i < S * S; i++) {
      const dome = clamp01(1 - v.f1[i] * 1.5), edge = v.f2[i] - v.f1[i], gap = edge < 0.05 ? 0.5 : 1;
      const b = (0.55 + 0.35 * v.id[i]) * (0.8 + 0.2 * det[i]) * gap;
      R[i] = b; G[i] = b * (0.98 - 0.04 * v.id[i]); B[i] = b * (0.94 - 0.08 * v.id[i]);
      h[i] = dome * 0.8 + det[i] * 0.2;
    }
    return bake(S, h, R, G, B, { strength: 3 });
  },
  dirt(S, seed = 7) {
    const low = makeHeight(S, 5, 4, seed), v = voronoi(S, 18, seed + 1), fine = grid(S, S / 2 | 0, S / 2 | 0, seed + 2);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let i = 0; i < S * S; i++) {
      const peb = v.id[i] > 0.82 ? clamp01(1 - v.f1[i] * 2.5) : 0;                // guijarros dispersos
      const b = 0.62 + 0.25 * low[i] + 0.1 * fine[i] + peb * 0.12;
      R[i] = b * 1.04; G[i] = b * 0.96; B[i] = b * (0.84 + 0.06 * low[i]);
      h[i] = low[i] * 0.55 + fine[i] * 0.2 + peb * 0.5;
    }
    return bake(S, h, R, G, B, { strength: 2.6 });
  },
  basalt(S, seed = 8) {
    const v = voronoi(S, 9, seed), det = makeHeight(S, 5, 9, seed + 1);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let i = 0; i < S * S; i++) {
      const edge = v.f2[i] - v.f1[i], crack = edge < 0.05 ? 0.25 : 1;
      const b = (0.45 + 0.3 * v.id[i]) * (0.7 + 0.3 * det[i]) * crack;
      R[i] = b * 1.05; G[i] = b * 0.97; B[i] = b * 0.94;
      h[i] = clamp01(edge * 4) * 0.7 + det[i] * 0.3;
    }
    return bake(S, h, R, G, B, { strength: 3.4 });
  },
  /** Sillares de piedra en hiladas: juntas, bisel, variación de tono por bloque y desgaste. */
  stone(S, seed = 9, { rows = 8, cols = 3, wear = 0.3, warm = 0 } = {}) {
    const det = makeHeight(S, 5, 10, seed), mid = makeHeight(S, 3, 4, seed + 1), r = mulberry32(seed + 2);
    const hash = new Float32Array(rows * cols * 2); for (let i = 0; i < hash.length; i++) hash[i] = r();
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let y = 0; y < S; y++) {
      const fy = y / S * rows, row = Math.floor(fy), v = fy - row;
      for (let x = 0; x < S; x++) {
        const i = y * S + x, fx = x / S * cols + (row % 2) * 0.5, bid = Math.floor(fx) % cols, u = fx - Math.floor(fx);
        const hs = hash[(row % rows) * cols + bid], hs2 = hash[rows * cols + (row % rows) * cols + bid];
        const du = Math.min(u, 1 - u) * 1.6, dv = Math.min(v, 1 - v), e = Math.min(du, dv * 1.2);
        const joint = e < 0.045 ? 0.35 + e * 8 : 1, bevel = clamp01(e * 7);
        const w = 1 - wear * 0.5 * (1 - det[i]) - wear * 0.25 * mid[i];
        const b = (0.66 + 0.3 * hs) * (0.78 + 0.22 * det[i]) * joint * w;
        R[i] = b * (1 + warm * 0.08 + 0.05 * hs2); G[i] = b * (1 - warm * 0.02); B[i] = b * (1 - warm * 0.12 - 0.04 * hs2);
        h[i] = bevel * 0.7 + det[i] * 0.3 + hs * 0.1;
      }
    }
    return bake(S, h, R, G, B, { strength: 3.6 });
  },
  marble(S, seed = 10) {
    const warp = makeHeight(S, 5, 3, seed), fine = makeHeight(S, 5, 8, seed + 1);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, vein = Math.abs(Math.sin((x / S * 2 + y / S * 1 + warp[i] * 3.2) * Math.PI * 2)), thin = Math.pow(1 - vein, 7);
      const sx = (x / S * 2) % 1, sy = (y / S * 2) % 1, joint = Math.min(sx, 1 - sx, sy, 1 - sy) < 0.006 ? 0.72 : 1;   // juntas de losas
      const b = (0.93 - 0.16 * thin - 0.04 * fine[i]) * joint;
      R[i] = b; G[i] = b * 0.995; B[i] = b * (1 + 0.012 * thin);
      h[i] = joint < 1 ? 0 : 0.6 + fine[i] * 0.05;
    }
    return bake(S, h, R, G, B, { strength: 1.2 });
  },
  bark(S, seed = 11) {
    const warp = makeHeight(S, 4, 4, seed), fine = grid(S, 64, 6, seed + 1);
    const h = arr(S), R = arr(S), G = arr(S), B = arr(S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, ridge = Math.sin((x / S * 14 + warp[i] * 2.5) * Math.PI * 2) * 0.5 + 0.5;
      const b = 0.5 + 0.35 * ridge + 0.15 * fine[i];
      R[i] = b * 1.05; G[i] = b * 0.95; B[i] = b * 0.82;
      h[i] = ridge * 0.7 + fine[i] * 0.3;
    }
    return bake(S, h, R, G, B, { strength: 3 });
  },
  /** Normal de agua: ondas cruzadas (solo se usa el normal; el albedo es neutro). */
  water(S, seed = 12) {
    const a = makeHeight(S, 5, 6, seed), b = makeHeight(S, 4, 11, seed + 1), h = arr(S), L = arr(S);
    for (let i = 0; i < S * S; i++) { h[i] = a[i] * 0.6 + b[i] * 0.4; L[i] = 1; }
    return bake(S, h, L, L, L, { strength: 1.1 });
  },
};

// Variantes de piedra por monumento
GEN.sandstone = (S, seed) => GEN.stone(S, seed ?? 13, { rows: 7, cols: 3, wear: 0.55, warm: 1 });
GEN.blocks = (S, seed) => GEN.stone(S, seed ?? 16, { rows: 3, cols: 2, wear: 0.35, warm: 0 });   // muros del borde (bloques grandes)
GEN.blocksSand = (S, seed) => GEN.stone(S, seed ?? 17, { rows: 3, cols: 2, wear: 0.5, warm: 1 });
GEN.ashlar = (S, seed) => GEN.stone(S, seed ?? 14, { rows: 9, cols: 3, wear: 0.25, warm: 0 });

const cache = {};
/** Superficie por tipo (se genera una vez y se reutiliza). size: lado en píxeles. */
export function surface(kind, size = 512) {
  const key = kind + size;
  if (!cache[key]) cache[key] = (GEN[kind] || GEN.grass)(size);
  return cache[key];
}

// ── Material de arquitectura con mapeo triplanar (el patrón de sillares tiene el mismo tamaño en todas las caras) ──
const archCache = {};
export function archMat(kind = 'stone', scale = 0.25) {
  const key = kind + scale;
  if (archCache[key]) return archCache[key];
  const tex = surface(kind, 512);
  const m = stdMat({ vertexColors: true, roughness: 0.92, metalness: 0, map: tex.map, bumpMap: tex.normalMap });
  m.onBeforeCompile = sh => {
    sh.uniforms.triScale = { value: scale };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNor = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor; uniform float triScale; float triH;')
      .replace('#include <map_fragment>', `
        vec3 bw = pow(abs(normalize(vWNor)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
        vec3 tcx = texture2D(map, vWPos.zy * triScale).rgb, tcy = texture2D(map, vWPos.xz * triScale).rgb, tcz = texture2D(map, vWPos.xy * triScale).rgb;
        vec3 tc = tcx * bw.x + tcy * bw.y + tcz * bw.z;
        diffuseColor.rgb *= tc;
        triH = dot(tc, vec3(0.33));`)
      .replace('#include <normal_fragment_maps>', 'normal = perturbNormalArb(-vViewPosition, normal, vec2(dFdx(triH), dFdy(triH)) * 6.0, faceDirection);');
  };
  m.customProgramCacheKey = () => 'arch' + key;
  m.userData.shared = true;   // se reutiliza entre mapas: no se libera al reconstruir el recinto
  return (archCache[key] = m);
}

// ── Agua: normal compartido que se desplaza lentamente ──
export function waterNormal() { return surface('water', 256).normalMap; }
export function animateWater(t) {
  const n = waterNormal(); n.repeat.set(6, 6); n.offset.set(t * 0.012, t * 0.007);
}
