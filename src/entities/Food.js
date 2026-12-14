// Presas (comida) y utilidades de coordenadas de la cuadrícula.
// 10 presas con modelo procedural y animación propia (saltito, picoteo, aleteo...).
import * as THREE from 'three';
import { GRID, state } from '../core/State.js';
import { ctx } from '../world/Scene.js';
import { victory } from '../ui/Overlays.js';
import { stdMat, detailMat } from '../world/Materials.js';
import * as M from '../world/Models.js';
import { isObstacle } from './Obstacles.js';

export function gridToWorld(gx, gy) {
  return new THREE.Vector3(gx - GRID / 2 + 0.5, 0.5, gy - GRID / 2 + 0.5);
}

// size = lado máximo de la presa en celdas; anim = tipo de movimiento ocioso
export const PREYS = {
  manzana:   { nombre: 'Manzana', desc: 'Fruta con brillo', color: 0xd32f2f, size: 0.72, anim: 'float', model: () => M.apple() },
  raton:     { nombre: 'Ratón', desc: 'Veloz y nervioso', color: 0x8a8077, size: 0.8, anim: 'scurry', model: () => M.mouse() },
  conejo:    { nombre: 'Conejo', desc: 'Salta sin parar', color: 0x9a8268, size: 0.85, anim: 'hop', model: () => M.rabbit() },
  rana:      { nombre: 'Rana', desc: 'Pequeños saltos', color: 0x4f9a3a, size: 0.75, anim: 'hop', model: () => M.frog() },
  pollo:     { nombre: 'Pollo', desc: 'Picotea el suelo', color: 0xf0ece4, size: 0.85, anim: 'peck', model: () => M.chicken() },
  huevo:     { nombre: 'Huevo en el nido', desc: 'Quieto en su nido', color: 0xf2e6cf, size: 0.62, anim: 'rock', model: () => M.egg() },
  pez:       { nombre: 'Pez', desc: 'Coleteando en tierra', color: 0x7a98ac, size: 0.8, anim: 'flop', model: () => M.fish() },
  lagartija: { nombre: 'Lagartija', desc: 'Ágil y escurridiza', color: 0x7a8a3a, size: 0.85, anim: 'scurry', model: () => M.lizard() },
  pajaro:    { nombre: 'Pajarito', desc: 'Pía y picotea', color: 0x8a5a2e, size: 0.7, anim: 'peck', model: () => M.songbird() },
  grillo:    { nombre: 'Grillo', desc: 'Salta y canta', color: 0x6a9a2a, size: 0.65, anim: 'hop', model: () => M.cricket() },
};
const PREY_KEYS = Object.keys(PREYS);
export const PREY_MIX = 'mix'; // opción "surtido": una presa distinta en cada aparición

const geoCache = {};
let preyMat = null;
function preyGeo(key) {
  if (geoCache[key]) return geoCache[key];
  const spec = PREYS[key], g = spec.model();
  g.computeBoundingBox();
  const b = g.boundingBox, sz = b.getSize(new THREE.Vector3());
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);   // centrada y apoyada en el suelo
  g.scale(...Array(3).fill(spec.size / Math.max(sz.x, sz.y, sz.z)));
  return (geoCache[key] = g);
}

/** Construye todas las presas y compila su shader antes de jugar (evita tirones al aparecer la primera). */
export function warmPreys() {
  const g = new THREE.Group(); g.position.set(0, 2, 0);
  for (const k of PREY_KEYS) { const m = createPreyMesh(k); m.scale.setScalar(0.01); g.add(m); }
  ctx.scene.add(g);
  setTimeout(() => ctx.scene.remove(g), 600); // la geometría queda en caché y el programa ya está compilado
}

export function currentPreyKey() {
  return state.foodType === PREY_MIX ? PREY_KEYS[Math.floor(Math.random() * PREY_KEYS.length)] : (PREYS[state.foodType] ? state.foodType : 'manzana');
}

/** Crea el Mesh de una presa (sin añadirlo a la escena). Lo usa también la vista previa del menú. */
export function createPreyMesh(key) {
  if (!preyMat) preyMat = detailMat({ roughness: 0.7 });
  const mesh = new THREE.Mesh(preyGeo(key), preyMat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

export function spawnFood() {
  const occupied = new Set(state.segments.map(s => s.x + ',' + s.y));
  const free = [];
  for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (!occupied.has(x + ',' + y) && !isObstacle(x, y)) free.push({ x, y });
  if (free.length === 0) { victory(); return; }
  state.food = free[Math.floor(Math.random() * free.length)];
  clearFood();

  const key = currentPreyKey();
  const g = new THREE.Group();
  const mesh = createPreyMesh(key);
  g.add(mesh);
  g.position.copy(gridToWorld(state.food.x, state.food.y)); g.position.y = 0.02;
  g.rotation.y = Math.random() * Math.PI * 2;
  g.userData = { mesh, anim: PREYS[key].anim, phase: Math.random() * 6.28, baseRot: g.rotation.y };
  state.foodMesh = g;
  ctx.scene.add(g);
}

// Animación ociosa de la presa según su especie
export function updateFood(now) {
  const g = state.foodMesh;
  if (!g) return;
  const u = g.userData, m = u.mesh, t = now / 1000 + u.phase;
  m.position.y = 0; m.rotation.set(0, 0, 0);
  switch (u.anim) {
    case 'float': m.position.y = 0.14 + Math.sin(t * 3) * 0.06; g.rotation.y = now * 0.0015; break;
    case 'hop': { const c = (t * 0.7) % 1; if (c < 0.28) { const k = Math.sin(c / 0.28 * Math.PI); m.position.y = k * 0.28; m.rotation.x = -Math.cos(c / 0.28 * Math.PI) * 0.25; } break; }
    case 'peck': { const c = (t * 0.55) % 1; if (c < 0.3) m.rotation.x = Math.sin(c / 0.3 * Math.PI) * 0.55; g.rotation.y = u.baseRot + Math.sin(t * 0.4) * 0.5; break; }
    case 'scurry': { const c = (t * 0.45) % 1; g.rotation.y = u.baseRot + (c < 0.35 ? Math.sin(t * 14) * 0.18 : Math.sin(t * 0.8) * 0.3); if (c < 0.35) m.position.x = Math.sin(t * 14) * 0.02; break; }
    case 'flop': { const c = (t * 0.6) % 1; if (c < 0.3) { m.rotation.z = Math.sin(t * 22) * 0.3; m.position.y = Math.abs(Math.sin(t * 11)) * 0.1; } break; }
    case 'rock': m.rotation.z = Math.sin(t * 1.6) * 0.05; break;
  }
}

export function clearFood() {
  if (!state.foodMesh) return;       // la geometría y el material se comparten (caché): no se liberan
  ctx.scene.remove(state.foodMesh);
  state.foodMesh = null;
}
