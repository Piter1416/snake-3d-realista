// Obstáculos de la campaña: rocas instanciadas en celdas libres. Chocar con una termina el nivel.
// Cada roca se coloca comprobando que el tablero sigue siendo conexo (la comida siempre es alcanzable).
import * as THREE from 'three';
import { GRID, state } from '../core/State.js';
import { ctx, _dummy } from '../world/Scene.js';
import { detailMat } from '../world/Materials.js';
import { FLORA } from '../world/Models.js';
import { THEMES } from '../world/Maps.js';
import { gridToWorld } from './Food.js';

let meshes = [], cells = new Set();
export const isObstacle = (x, y) => cells.has(x + ',' + y);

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
  muralla:  [['bloque', 0xb5a58a, 3, 1], ['roca', 0x8a8a8a, 3, 1], ['arbusto', 0x5a7a4a, 2.5, 1.7], ['piedras', 0x7a7a7e, 2, 1.3]],
  petra:    [['bloque', 0xc07a50, 3, 1], ['piedras', 0xb87850, 3, 1.3], ['cactus', 0x4f8a45, 2, 1.5], ['roca', 0xa86a44, 2.5, 1]],
  cristo:   [['arbusto', 0x2f7a3e, 3.5, 1.8], ['roca', 0x7a7a70, 2.5, 1], ['tocon', 0x6a4a32, 2.5, 1.9], ['bambu', 0x8fbf5a, 1.5, 1.1]],
  machu:    [['bloque', 0x8a8a78, 3.5, 1], ['roca', 0x8a8a80, 3, 1], ['arbusto', 0x5a8a4a, 2.5, 1.7], ['piedras', 0x9a9a8a, 2, 1.3]],
  chichen:  [['bloque', 0xb8b098, 3, 1], ['tocon', 0x5a4a32, 2.5, 1.9], ['arbusto', 0x2f6a30, 3, 1.8], ['piedras', 0x9a9480, 2, 1.3]],
  coliseo:  [['bloque', 0xd8c8a0, 3, 1], ['piedras', 0xc8b890, 3, 1.3], ['arbusto', 0x4a6a3a, 2.5, 1.7], ['roca', 0x9a8a6a, 2, 1]],
  taj:      [['bloque', 0xf4f0e8, 3, 1], ['arbusto', 0x4a8a50, 3, 1.7], ['piedras', 0xd8d0c0, 2.5, 1.3], ['lantern', 0xc8c0b0, 2, 1]],
  giza:     [['bloque', 0xd8b878, 3.5, 1], ['piedras', 0xb89868, 3, 1.3], ['roca', 0xa88858, 2.5, 1]],
};
const NAMES = {
  bosque: 'Troncos, rocas y arbustos', selva: 'Troncos, arbustos y cañas', pantano: 'Troncos, juncos y arbustos', desierto: 'Cactus, bloques y rocas',
  sakura: 'Piedras, faroles y arbustos', playa: 'Rocas y troncos de playa', sabana: 'Rocas, matorrales y tocones', tundra: 'Bloques de nieve y rocas',
  montana: 'Rocas y bloques', volcan: 'Basalto y bloques',
  muralla: 'Bloques y rocas', petra: 'Bloques y cactus', cristo: 'Arbustos y troncos', machu: 'Bloques de piedra', chichen: 'Bloques y arbustos', coliseo: 'Ruinas', taj: 'Mármol y jardín', giza: 'Bloques de arena',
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
    const geo = kind === 'bloque' ? blockGeo(col) : FLORA[kind](col);
    const m = new THREE.InstancedMesh(geo, detailMat({ roughness: 0.95 }), list.length);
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
