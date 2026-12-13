// Comida (manzana) y utilidades de coordenadas de la cuadrícula.
import * as THREE from 'three';
import { GRID, state } from '../core/State.js';
import { ctx } from '../world/Scene.js';
import { THEMES } from '../world/Maps.js';
import { victory } from '../ui/Overlays.js';
import { stdMat, physMat } from '../world/Materials.js';

export function gridToWorld(gx, gy) {
  return new THREE.Vector3(gx - GRID / 2 + 0.5, 0.5, gy - GRID / 2 + 0.5);
}

export function spawnFood() {
  const occupied = new Set(state.segments.map(s => s.x + ',' + s.y));
  const free = [];
  for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (!occupied.has(x + ',' + y)) free.push({ x, y });
  if (free.length === 0) { victory(); return; }
  state.food = free[Math.floor(Math.random() * free.length)];

  if (state.foodMesh) {
    state.foodMesh.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
    ctx.scene.remove(state.foodMesh);
    state.foodMesh = null;
  }

  const th = THEMES[state.currentTheme];
  const apple = new THREE.Group();

  const bodyGeo = new THREE.SphereGeometry(0.34, 24, 24);
  bodyGeo.scale(1.0, 0.9, 1.0);
  // Fruta con barniz (clearcoat). Sin transmission: añade un pase extra de render muy caro.
  const body = new THREE.Mesh(bodyGeo, physMat({ color: th.sol === 0xfff8d0 ? 0xe53935 : 0xff5252, roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.15, sheen: 0.3, sheenColor: new THREE.Color(0xff9a9a) }));
  body.castShadow = true;
  apple.add(body);

  const shine = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 }));
  shine.position.set(-0.15, 0.18, 0.15); shine.scale.set(1, 0.6, 1);
  apple.add(shine);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.18, 6), stdMat({ color: 0x5d4037, roughness: 0.9 }));
  stem.position.set(0, 0.34, 0); stem.rotation.x = 0.25;
  apple.add(stem);

  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.09), stdMat({ color: 0x4caf50, roughness: 0.7, side: THREE.DoubleSide }));
  leaf.position.set(0.12, 0.42, 0); leaf.rotation.y = 0.5; leaf.rotation.z = -0.4;
  apple.add(leaf);

  apple.position.copy(gridToWorld(state.food.x, state.food.y));
  apple.userData = { baseY: apple.position.y, phase: Math.random() * Math.PI * 2 };
  state.foodMesh = apple;
  ctx.scene.add(apple);
}

// Flotar y girar la manzana
export function updateFood(now) {
  const f = state.foodMesh;
  if (!f) return;
  f.position.y = f.userData.baseY + Math.sin(now * 0.003 + f.userData.phase) * 0.07;
  f.rotation.y = now * 0.0015;
}

export function clearFood() {
  if (!state.foodMesh) return;
  state.foodMesh.traverse(c => { if (c.geometry) c.geometry.dispose(); });
  ctx.scene.remove(state.foodMesh);
  state.foodMesh = null;
}
