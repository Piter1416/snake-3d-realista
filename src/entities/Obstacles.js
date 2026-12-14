// Obstáculos de la campaña: rocas instanciadas en celdas libres. Chocar con una termina el nivel.
// Cada roca se coloca comprobando que el tablero sigue siendo conexo (la comida siempre es alcanzable).
import * as THREE from 'three';
import { GRID, state } from '../core/State.js';
import { ctx, _dummy } from '../world/Scene.js';
import { detailMat } from '../world/Materials.js';
import { FLORA, part, merge, shade, quadruped, lizard } from '../world/Models.js';
import { THEMES } from '../world/Maps.js';
import { gridToWorld } from './Food.js';

let meshes = [], cells = new Set();
export const isObstacle = (x, y) => cells.has(x + ',' + y);

// Fauna y piezas locales de cada maravilla (geometrías con los pies en y = 0, miran a +Z)
const geo = { cyl: (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), box: (w, h, d) => new THREE.BoxGeometry(w, h, d), cone: (r, h, n = 8) => new THREE.ConeGeometry(r, h, n), sph: r => new THREE.SphereGeometry(r, 10, 8) };
const EXTRA = {
  panda:    () => quadruped({ body: 0xf2f2ee, legC: 0x1c1c1c, legLen: 0.22, bw: 0.2, bh: 0.22, bl: 0.3, neckLen: 0.1, neckAng: 0.9, headR: 0.12, snout: 0.9, tail: 0.04 }),
  camello:  () => quadruped({ body: 0xc9a56a, humps: 1, legLen: 0.58, bw: 0.15, bh: 0.2, bl: 0.45, neckLen: 0.45, neckAng: 0.5, headR: 0.085, snout: 1.5, tail: 0.12 }),
  llama:    () => quadruped({ body: 0xe8dcc4, legLen: 0.45, bw: 0.12, bh: 0.16, bl: 0.28, neckLen: 0.5, neckAng: 0.3, headR: 0.06, snout: 1.4, ears: 'long', tail: 0.06 }),
  capibara: () => quadruped({ body: 0x8a6a48, legLen: 0.1, bw: 0.13, bh: 0.13, bl: 0.28, neckLen: 0.06, neckAng: 1.1, headR: 0.09, snout: 1.5, tail: 0.01 }),
  jaguar:   () => quadruped({ body: 0xd9a441, pattern: 'spots', legLen: 0.25, bw: 0.11, bh: 0.13, bl: 0.3, neckLen: 0.14, neckAng: 0.8, headR: 0.08, snout: 1.2, tail: 0.35, tailR: 0.03 }),
  lobo:     () => quadruped({ body: 0x8a8a8e, belly: 0xd8d8d8, legLen: 0.3, bw: 0.09, bh: 0.11, bl: 0.25, neckLen: 0.14, neckAng: 0.85, headR: 0.07, snout: 1.8, ears: 'long', tail: 0.25 }),
  elefante: () => quadruped({ body: 0x8a8a90, legLen: 0.4, legR: 0.07, bw: 0.28, bh: 0.32, bl: 0.5, neckLen: 0.14, neckAng: 0.9, headR: 0.17, snout: 2.4, tail: 0.2 }),
  gato:     () => quadruped({ body: 0x262626, legLen: 0.14, bw: 0.06, bh: 0.07, bl: 0.14, neckLen: 0.07, neckAng: 0.9, headR: 0.06, snout: 1, ears: 'long', tail: 0.22 }),
  iguana:   () => lizard(0x5a9a3a),
  cipres:   () => merge([part(geo.cyl(0.05, 0.07, 0.3), 0x5a4030, { y: 0.15 }), part(geo.cone(0.3, 1.7, 8), 0x2c4a2c, { y: 1.0, sx: 0.8 }), part(geo.cone(0.24, 0.9, 8), 0x35573a, { y: 0.7, sx: 0.9 })]),
  columna:  () => merge([part(geo.box(0.7, 0.18, 0.7), 0xd2c6a6, { y: 0.09 }), part(geo.cyl(0.26, 0.3, 0.8, 12), 0xe6dabc, { y: 0.58 }), part(geo.box(0.62, 0.14, 0.62), 0xd2c6a6, { y: 1.05 }),
    part(geo.cyl(0.26, 0.26, 0.25, 12), 0xdfd2b2, { x: 0.55, y: 0.13, rz: Math.PI / 2, ry: 0.4 })]),
  obelisco: () => merge([part(geo.box(0.8, 0.22, 0.8), 0xc8aa72, { y: 0.11 }), part(geo.cone(0.36, 2.1, 4), 0xe0c890, { y: 1.3, ry: Math.PI / 4, sx: 0.8, sz: 0.8 }), part(geo.cone(0.1, 0.25, 4), 0xe0b84a, { y: 2.4, ry: Math.PI / 4 })]),
  fuente:   () => merge([part(geo.cyl(0.46, 0.5, 0.3, 14), 0xf2ede2, { y: 0.15 }), part(geo.cyl(0.36, 0.36, 0.05, 14), 0x6ab4c8, { y: 0.31 }), part(geo.cyl(0.07, 0.09, 0.55, 8), 0xf2ede2, { y: 0.55 }), part(geo.sph(0.12), 0xf2ede2, { y: 0.86 })]),
};

// Obstáculos variados según el mapa: [forma, color, peso, escala]
const MIX = {
  bosque:   [['tocon', 0x6a4a32, 3, 1.9], ['roca', 0x7a7468, 2.5, 1], ['arbusto', 0x2f6b3a, 2.5, 1.7], ['piedras', 0x8a8580, 2, 1.3]],
  selva:    [['tocon', 0x5a4a32, 3, 1.9], ['arbusto', 0x1f6a30, 3.5, 1.8], ['bambu', 0x8fbf5a, 1.5, 1.1], ['roca', 0x4a4a32, 2, 1]],
  pantano:  [['tocon', 0x3a4a32, 3.5, 1.9], ['arbusto', 0x3a6a3a, 2.5, 1.7], ['junco', 0x6f8f3a, 2, 1.8], ['roca', 0x4a5a4a, 2, 1]],
  desierto: [['bloque', 0xc99a5a, 3, 1], ['cactus', 0x4f8a45, 3.5, 1.5], ['roca', 0xa08060, 2, 1], ['piedras', 0xb09070, 1.5, 1.3]],
  sakura:   [['piedras', 0x8a8580, 3, 1.3], ['roca', 0x7a5a4a, 2, 1], ['arbusto', 0xf4a6bf, 3, 1.7], ['lantern', 0xc8c0b0, 2, 1]],
  playa:    [['roca', 0x9a8a6a, 3.5, 1], ['piedras', 0xc8b88a, 3, 1.3], ['tronco', 0x9a7a52, 3.5, 1.3]],
  sabana:   [['roca', 0x8a6a3a, 3, 1], ['hierbaAlta', 0xb8a060, 3.5, 1.9], ['tocon', 0x8a6a3a, 3.5, 1.9]],
  tundra:   [['bloque', 0xeaf4ff, 4, 1], ['roca', 0x8fa9c4, 3, 1], ['piedras', 0xdfe9f2, 3, 1.3]],
  montana:  [['roca', 0x6a6a68, 4.5, 1.1], ['piedras', 0x8a8a88, 3, 1.3], ['bloque', 0x7a7a78, 2.5, 1]],
  volcan:   [['bloque', 0x2a2422, 3.5, 1], ['volcanica', 0x2a2626, 4, 1.2], ['roca', 0x3a2a26, 2.5, 1]],
  muralla:  [['panda', 0x000000, 2.5, 3.2], ['bambu', 0x8fbf5a, 3.5, 1.1], ['pino', 0x2f6b3a, 2.5, 1.4], ['bloque', 0xb5a58a, 2, 1], ['roca', 0x8a8a8a, 1.5, 1]],
  petra:    [['camello', 0x000000, 2.5, 2.6], ['bloque', 0xc07a50, 3, 1], ['arbolMuerto', 0x6a4a34, 2, 1.3], ['roca', 0xa86a44, 2.5, 1], ['piedras', 0xb87850, 1.5, 1.3]],
  cristo:   [['palmera', 0x3f8f3a, 2.5, 1.1], ['helecho', 0x2f8f3a, 3, 2], ['capibara', 0x000000, 2, 3.4], ['arbusto', 0x2f7a3e, 2.5, 1.7], ['roca', 0x8a8a84, 1.5, 1]],
  machu:    [['llama', 0x000000, 3.5, 2.8], ['helecho', 0x4f8f45, 2, 2], ['hierbaAlta', 0x9aa05a, 2, 1.9], ['bloque', 0x8a8a78, 2.5, 1], ['roca', 0x8a8a80, 1.5, 1]],
  chichen:  [['jaguar', 0x000000, 2, 3.4], ['iguana', 0x000000, 2, 4.5], ['cactus', 0x5a9a4a, 2, 1.5], ['roble', 0x2f6a30, 2, 1.3], ['bloque', 0xb8b098, 3, 1]],
  coliseo:  [['cipres', 0x2c4a2c, 3, 1.3], ['columna', 0xe0d4b4, 3, 1.6], ['lobo', 0x000000, 1.5, 3.6], ['bloque', 0xd8c8a0, 2, 1], ['arbusto', 0x7a8a5a, 1.5, 1.7]],
  taj:      [['elefante', 0x000000, 1.5, 2.4], ['cipres', 0x2c5a34, 2, 1.3], ['fuente', 0xf2ede2, 1.5, 1.5], ['flor', 0xe84a6a, 3, 3.5], ['bloque', 0xf4f0e8, 2.5, 1]],
  giza:     [['camello', 0x000000, 2, 2.6], ['gato', 0x000000, 1.5, 4.6], ['obelisco', 0xe0c890, 2, 1.4], ['palmera', 0x5a8f3a, 2.5, 1.1], ['junco', 0x7a9a3a, 2, 1.8], ['bloque', 0xd8b878, 2.5, 1]],
};
const NAMES = {
  bosque: 'Troncos, rocas y arbustos', selva: 'Troncos, arbustos y cañas', pantano: 'Troncos, juncos y arbustos', desierto: 'Cactus, bloques y rocas',
  sakura: 'Piedras, faroles y arbustos', playa: 'Rocas y troncos de playa', sabana: 'Rocas, matorrales y tocones', tundra: 'Bloques de nieve y rocas',
  montana: 'Rocas y bloques', volcan: 'Basalto y bloques',
  muralla: 'Pandas, bambú y pinos', petra: 'Camellos, roca tallada y enebros', cristo: 'Palmeras, capibaras y helechos', machu: 'Llamas, ichu y piedra inca', chichen: 'Jaguares, iguanas y ceibas', coliseo: 'Cipreses, columnas rotas y lobos', taj: 'Elefantes, rosas y fuentes de mármol', giza: 'Camellos, gatos, obeliscos y papiros',
};
export const obstacleName = id => NAMES[id] || NAMES.bosque;

function blockGeo(c) {
  const g = new THREE.BoxGeometry(0.86, 0.72, 0.86); g.translate(0, 0.36, 0);
  const col = new THREE.Color(c), arr = [];
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) > 0.6 ? 1.12 : 1; arr.push(col.r * k, col.g * k, col.b * k); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

// Conectividad con índices numéricos (rápida incluso con cientos de obstáculos en tableros grandes)
let _seen = null, _stack = null;
function connected(blocked, start) {
  const N = GRID * GRID;
  if (!_seen || _seen.length < N) { _seen = new Uint8Array(N); _stack = new Int32Array(N); }
  _seen.fill(0, 0, N);
  let sp = 0, count = 1; _stack[sp++] = start; _seen[start] = 1;
  while (sp) {
    const i = _stack[--sp], x = i % GRID, y = (i / GRID) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + (d === 0) - (d === 1), ny = y + (d === 2) - (d === 3);
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const j = ny * GRID + nx;
      if (_seen[j] || blocked.has(j)) continue;
      _seen[j] = 1; count++; _stack[sp++] = j;
    }
  }
  return count === N - blocked.size;
}

export function clearObstacles() {
  for (const m of meshes) { ctx.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
  meshes = []; cells = new Set();
}

/** Coloca n obstáculos variados lejos de la cabeza de salida y del cuerpo; el tablero sigue siendo conexo. */
export function buildObstacles(n, head = null, avoid = null) {
  clearObstacles();
  if (n <= 0) return;
  const c = Math.floor(GRID / 2), h = head || { x: c, y: c }, blocked = new Set();
  const safe = (x, y) => (Math.abs(y - h.y) <= 1 && x >= h.x - 2 && x <= h.x + 6) || (avoid && avoid.has(x + ',' + y));
  const start = h.y * GRID + h.x;
  for (let tries = 0; blocked.size < n && tries < n * 20; tries++) {
    const x = (Math.random() * GRID) | 0, y = (Math.random() * GRID) | 0, k = y * GRID + x;
    if (blocked.has(k) || safe(x, y)) continue;
    blocked.add(k);
    if (!connected(blocked, start)) blocked.delete(k);
  }
  cells = new Set([...blocked].map(k => (k % GRID) + ',' + ((k / GRID) | 0)));

  // Reparto por tipo según los pesos del mapa
  const mix = MIX[state.currentTheme] || MIX.bosque, total = mix.reduce((a, m) => a + m[2], 0);
  const groups = mix.map(() => []);
  for (const k of blocked) {
    let r = Math.random() * total, i = 0;
    while (i < mix.length - 1 && (r -= mix[i][2]) > 0) i++;
    groups[i].push(k);
  }
  mix.forEach(([kind, col, , big], gi) => {
    const list = groups[gi]; if (!list.length) return;
    const g = kind === 'bloque' ? blockGeo(col) : EXTRA[kind] ? EXTRA[kind]() : FLORA[kind](col);
    const m = new THREE.InstancedMesh(g, detailMat({ roughness: 0.95 }), list.length);
    list.forEach((k, i) => {
      const p = gridToWorld(k % GRID, (k / GRID) | 0);
      _dummy.position.set(p.x, 0, p.z); _dummy.rotation.set(0, Math.random() * 6.28, 0);
      const s = (0.95 + Math.random() * 0.45) * big; _dummy.scale.set(s, s * (0.9 + Math.random() * 0.4), s);
      _dummy.updateMatrix(); m.setMatrixAt(i, _dummy.matrix);
    });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    ctx.scene.add(m); meshes.push(m);
  });
}
