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
export function buildObstacles(n) {
  clearObstacles();
  if (n <= 0) return;
  const c = Math.floor(GRID / 2), blocked = new Set();
  const safe = (x, y) => Math.abs(y - c) <= 1 && x >= c - 2 && x <= c + 6;      // pasillo de salida
  for (let tries = 0; blocked.size < n && tries < n * 30; tries++) {
    const x = (Math.random() * GRID) | 0, y = (Math.random() * GRID) | 0, k = x + ',' + y;
    if (blocked.has(k) || safe(x, y)) continue;
    blocked.add(k);
    if (!connected(blocked, c + ',' + c)) blocked.delete(k);
  }
  cells = blocked;
  const th = THEMES[state.currentTheme] || THEMES.bosque;
  const geo = FLORA.roca(th.muro);
  mesh = new THREE.InstancedMesh(geo, detailMat({ roughness: 0.95 }), blocked.size);
  let i = 0;
  for (const k of blocked) {
    const [x, y] = k.split(',').map(Number), p = gridToWorld(x, y);
    _dummy.position.set(p.x, 0, p.z); _dummy.rotation.set(0, Math.random() * 6.28, 0);
    const s = 1.1 + Math.random() * 0.5; _dummy.scale.set(s, s * (0.9 + Math.random() * 0.5), s);
    _dummy.updateMatrix(); mesh.setMatrixAt(i++, _dummy.matrix);
  }
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  ctx.scene.add(mesh);
}
