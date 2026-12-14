// Obstáculos de la campaña: rocas instanciadas en celdas libres. Chocar con una termina el nivel.
// Cada roca se coloca comprobando que el tablero sigue siendo conexo (la comida siempre es alcanzable).
import * as THREE from 'three';
import { GRID, state } from '../core/State.js';
import { ctx, _dummy } from '../world/Scene.js';
import { detailMat } from '../world/Materials.js';
import { FLORA } from '../world/Models.js';
import { THEMES } from '../world/Maps.js';
import { gridToWorld } from './Food.js';

let mesh = null, cells = new Set();

// Obstáculo según el mapa: troncos en bosque/selva/pantano, bloques de nieve/adobe/basalto, rocas en el resto
const OBST = {
  bosque: ['tocon', 0x6a4a32, 'Troncos'], selva: ['tocon', 0x5a4a32, 'Troncos'], pantano: ['tocon', 0x3a4a32, 'Troncos podridos'],
  desierto: ['bloque', 0xc99a5a, 'Bloques de adobe'], tundra: ['bloque', 0xeaf4ff, 'Bloques de nieve'], volcan: ['bloque', 0x2a2422, 'Bloques de basalto'],
  sakura: ['piedras', 0x8a8580, 'Piedras'], playa: ['roca', 0x9a8a6a, 'Rocas'], sabana: ['roca', 0x8a6a3a, 'Rocas'], montana: ['roca', 0x6a6a68, 'Rocas'],
};
export const obstacleName = id => (OBST[id] || OBST.bosque)[2];

function blockGeo(c) {
  const g = new THREE.BoxGeometry(0.86, 0.72, 0.86); g.translate(0, 0.36, 0);
  const col = new THREE.Color(c), arr = [];
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) > 0.6 ? 1.12 : 1; arr.push(col.r * k, col.g * k, col.b * k); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}
export const isObstacle = (x, y) => cells.has(x + ',' + y);

function connected(blocked, startKey) {
  const total = GRID * GRID - blocked.size;
  const seen = new Set([startKey]), stack = [startKey];
  while (stack.length) {
    const [x, y] = stack.pop().split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || blocked.has(k) || seen.has(k)) continue;
      seen.add(k); stack.push(k);
    }
  }
  return seen.size === total;
}

export function clearObstacles() {
  if (mesh) { ctx.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh = null; }
  cells = new Set();
}

/** Coloca n rocas lejos de la cabeza de salida (centro, rumbo +X). */
export function buildObstacles(n, head = null, avoid = null) {
  clearObstacles();
  if (n <= 0) return;
  const c = Math.floor(GRID / 2), blocked = new Set(), h = head || { x: c, y: c };
  const safe = (x, y) => (Math.abs(y - h.y) <= 1 && x >= h.x - 2 && x <= h.x + 6) || (avoid && avoid.has(x + ','+ y));      // pasillo de salida y cuerpo de la serpiente
  for (let tries = 0; blocked.size < n && tries < n * 30; tries++) {
    const x = (Math.random() * GRID) | 0, y = (Math.random() * GRID) | 0, k = x + ',' + y;
    if (blocked.has(k) || safe(x, y)) continue;
    blocked.add(k);
    if (!connected(blocked, h.x + ',' + h.y)) blocked.delete(k);
  }
  cells = blocked;
  const th = THEMES[state.currentTheme] || THEMES.bosque, [kind, col] = OBST[state.currentTheme] || OBST.bosque;
  const geo = kind === 'bloque' ? blockGeo(col) : FLORA[kind](kind === 'roca' ? col : col);
  const big = kind === 'tocon' ? 1.9 : kind === 'piedras' ? 1.3 : 1;
  mesh = new THREE.InstancedMesh(geo, detailMat({ roughness: 0.95 }), blocked.size);
  let i = 0;
  for (const k of blocked) {
    const [x, y] = k.split(',').map(Number), p = gridToWorld(x, y);
    _dummy.position.set(p.x, 0, p.z); _dummy.rotation.set(0, Math.random() * 6.28, 0);
    const s = (1.1 + Math.random() * 0.5) * big; _dummy.scale.set(s, s * (0.9 + Math.random() * 0.5), s);
    _dummy.updateMatrix(); mesh.setMatrixAt(i++, _dummy.matrix);
  }
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  ctx.scene.add(mesh);
}
