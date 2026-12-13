// Bucle principal: tick lógico fijo + render por frame.
import * as THREE from 'three';
import { state } from './State.js';
import { ctx } from '../world/Scene.js';
import { updateAmbient } from '../world/Decor.js';
import { updateDayNight } from '../world/DayNightCycle.js';
import { step, updateSnakeVisual } from '../entities/Snake.js';
import { updateFood } from '../entities/Food.js';
import { updateParticles } from '../entities/Particles.js';
import { updateDebug } from './Debug.js';

const _desired = new THREE.Vector3();

const _orbit = new THREE.Vector3();
const _look = new THREE.Vector3(-1.5, 0.4, -0.6);
let lastAmb = 0, lastDN = 0;

function updateCamera(now) {
  if (state.freeCam) return; // freeCam: solo depuración
  const { camera } = ctx;

  // Menú: la cámara orbita suavemente alrededor de la serpiente decorativa
  // y el encuadre se desplaza a la derecha para dejar sitio al panel.
  const wantShift = state.inMenu && innerWidth > 900;
  const isShifted = !!(camera.view && camera.view.enabled);
  if (wantShift !== isShifted) {
    if (wantShift) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.16, 0, innerWidth, innerHeight);
    else camera.clearViewOffset();
  }
  if (state.inMenu) {
    const a = now * 0.00007;
    _orbit.set(_look.x + Math.cos(a) * 12, 7.5, _look.z + Math.sin(a) * 12);
    camera.position.lerp(_orbit, 0.04);
    camera.lookAt(_look);
    camera.fov += (55 - camera.fov) * 0.1; camera.updateProjectionMatrix();
    state.lastFrame = now;
    return;
  }

  if (state.vis.pos.length === 0) return;
  const { dir } = state;
  const headPos = state.vis.pos[0];
  const dt = Math.min((now - state.lastFrame) / 1000, 0.1);
  state.lastFrame = now;
  const k = 1 - Math.pow(0.001, dt);
  _desired.set(headPos.x - dir.x * 7, 9, headPos.z - dir.y * 7);
  camera.position.lerp(_desired, k);
  camera.lookAt(headPos.x + dir.x * 2, 0.5, headPos.z + dir.y * 2);
  const targetFov = now - state.lastEatTime > 100 ? 62 : 55;
  camera.fov += (targetFov - camera.fov) * 0.1;
  camera.updateProjectionMatrix();
}

export function animate(now) {
  requestAnimationFrame(animate);
  if (typeof now !== 'number') now = performance.now();

  // Oculta el loader tras el primer frame
  if (!state.initDone) {
    state.initDone = true;
    setTimeout(() => document.getElementById('loading').classList.add('hidden'), 50);
  }

  updateDayNight(Math.min(0.1, (now - lastDN) / 1000)); lastDN = now;

  if (state.running && !state.paused && !state.gameOverState) {
    if (state.lastTick === 0) state.lastTick = now;
    state.accumulated += now - state.lastTick;
    state.lastTick = now;
    if (state.accumulated >= state.tickMs) { state.accumulated -= state.tickMs; step(now); }
    if (state.accumulated > state.tickMs * 1.5) state.accumulated = 0;
  } else {
    state.lastTick = now;
  }

  updateSnakeVisual(now);
  updateFood(now);
  updateCamera(now);
  updateAmbient(now, Math.min(0.1, (now - lastAmb) / 1000)); lastAmb = now;
  updateParticles(now);

  ctx.renderer.info.reset();
  ctx.composer.render();
  updateDebug(now);
}
