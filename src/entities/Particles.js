// Partículas de comida/muerte (THREE.Points con buffers reutilizados).
import * as THREE from 'three';
import { state } from '../core/State.js';
import { ctx } from '../world/Scene.js';
import { THEMES } from '../world/Maps.js';

const MAX = 512;
const particles = [];
let lastParticleTime = 0;
let geo, mat, points;
const posArr = new Float32Array(MAX * 3);
const colArr = new Float32Array(MAX * 3);

export function initParticles() {
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  geo.setDrawRange(0, 0);
  mat = new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, opacity: 0.85, sizeAttenuation: true });
  points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  ctx.scene.add(points);
}

export function spawnParticles(worldPos, color, count) {
  for (let i = 0; i < count && particles.length < MAX; i++) {
    particles.push({
      pos: new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.07, 0.05 + Math.random() * 0.07, (Math.random() - 0.5) * 0.07),
      life: 0, maxLife: 300 + Math.random() * 300, color: new THREE.Color(color),
    });
  }
}

export function spawnEatEffect(worldPos) {
  const th = THEMES[state.currentTheme];
  spawnParticles(worldPos, th.particulas, 8);
  spawnParticles(worldPos, 0xfff8e1, 5);
  spawnParticles(worldPos, 0xffeb3b, 4);
  spawnParticles(worldPos, 0xffffff, 3);
}

export function spawnDeathEffect() {
  state.vis.pos.forEach(p => spawnParticles(p, 0x8fbc8f, 3));
}

export function updateParticles(now) {
  const dt = now - lastParticleTime; lastParticleTime = now;
  let n = 0;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life += dt;
    if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
    p.pos.add(p.vel);
    p.vel.y -= 0.00012;
    const o = 1 - p.life / p.maxLife;
    posArr[n * 3] = p.pos.x; posArr[n * 3 + 1] = p.pos.y; posArr[n * 3 + 2] = p.pos.z;
    colArr[n * 3] = p.color.r * o; colArr[n * 3 + 1] = p.color.g * o; colArr[n * 3 + 2] = p.color.b * o;
    n++;
  }
  geo.setDrawRange(0, n);
  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
  points.visible = n > 0;
}
