// Bucle principal: tick lógico fijo + render por frame.
import * as THREE from 'three';
import { state, GRID } from './State.js';
import { ctx, followLights, setShadowExtent } from '../world/Scene.js';
import { updateAmbient } from '../world/Decor.js';
import { updateFauna } from '../world/Fauna.js';
import { updateDayNight } from '../world/DayNightCycle.js';
import { step, updateSnakeVisual } from '../entities/Snake.js';
import { updateFood } from '../entities/Food.js';
import { updateParticles } from '../entities/Particles.js';
import { updateDebug } from './Debug.js';
import { applyQuality } from '../world/Scene.js';
import { isOnline, updateOnline } from '../online/OnlineGame.js';

let vigNow = 0;
const vignette = document.getElementById('vignette');
const _desired = new THREE.Vector3(), _zero = new THREE.Vector3();

const _orbit = new THREE.Vector3(), _lookTarget = new THREE.Vector3();
export const cam = { init: false, yaw: 0, look: new THREE.Vector3() };
const _look = new THREE.Vector3(-1.5, 0.4, -0.6);
let lastAmb = 0, lastDN = 0;
let fpsT = 0, fpsN = 0, fpsStart = 0, badWindows = 0;

// Calidad adaptativa: si la media de FPS jugando es baja durante 2 ventanas seguidas, baja un nivel
function adaptQuality(now) {
  if (!state.autoQuality || !state.running || state.paused || state.gameOverState || document.hidden) { fpsT = fpsN = 0; fpsStart = 0; return; }
  if (!fpsStart) { fpsStart = now; return; }
  if (now - fpsStart < 2000) return;              // ignora los primeros 2 s (compilación de shaders)
  fpsN++;
  if (now - fpsStart < 5000 + 3000 * badWindows) return;
  const fps = fpsN / ((now - fpsStart - 2000) / 1000);
  fpsStart = now - 2000; fpsN = 0;
  if (fps < 40 && ctx.quality !== 'baja') {
    if (++badWindows >= 2) {
      badWindows = 0; fpsStart = 0;
      const next = ctx.quality === 'alta' ? 'media' : 'baja';
      applyQuality(next);
      document.querySelectorAll('.q-btn').forEach(x => x.classList.toggle('active', x.dataset.q === next));
    }
  } else badWindows = 0;
}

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
    state.lastFrame = now; cam.init = false; state.camHideHead = false; camera.near = 0.1;
    if (vigNow) { vigNow = 0; vignette.style.opacity = 0; }
    if (state.vis.pos.length) followLights(state.vis.pos[0]);
    return;
  }

  if (state.vis.pos.length === 0) return;
  const headPos = state.vis.pos[0];
  const dt = Math.min((now - state.lastFrame) / 1000, 0.1);
  state.lastFrame = now;

  // Al morir (o en pausa de menú) se pasa a tercera persona para ver la escena
  const mode = state.gameOverState && state.camMode === 'primera' ? 'tercera' : state.camMode;
  state.camHideHead = mode === 'primera';
  if (mode === 'fija' || mode === 'cenital' || mode === 'alejada' || mode === 'orbital') { if (vigNow) { vigNow = 0; vignette.style.opacity = 0; } }
  // Cámara fija: el volumen de sombras cubre todo el tablero; en las demás, solo el entorno de la serpiente
  if (mode === 'fija') { setShadowExtent(Math.max(18, Math.min(30, GRID * 0.62))); followLights(_zero); }
  else { setShadowExtent(18); followLights(headPos); }

  // Rumbo suavizado: al girar, la cámara describe un arco en vez de saltar.
  const targetYaw = Math.atan2(state.dir.x, state.dir.y);
  if (!cam.init) { cam.init = true; cam.yaw = targetYaw; cam.look.set(headPos.x, 0.5, headPos.z); }
  let dyaw = targetYaw - cam.yaw;
  dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  // Suavidad de giro ajustable (1 = seco, 10 = muy suave); 5 = valor original
  cam.yaw += dyaw * (1 - Math.exp(-dt * (mode === 'primera' ? 9 : 3) * 5 / state.turnSmooth));
  // Viñeta de comodidad: oscurece los bordes mientras la cámara rota
  const vg = state.comfort && (mode === 'primera' || mode === 'hombro' || mode === 'tercera') ? Math.min(0.6, Math.abs(dyaw) * 0.6) : 0;
  if (Math.abs(vg - vigNow) > 0.02) { vigNow = vg; vignette.style.opacity = vg.toFixed(2); }
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  const k = Math.max(0, (GRID - 15) / 30);              // en tableros grandes la cámara se aleja un poco
  const eating = !state.comfort && now - state.lastEatTime <= 100;   // en modo comodidad el FOV no pulsa

  if (mode === 'primera') {
    // Ojos de la serpiente: justo delante y por encima de la cabeza, mirando ligeramente hacia abajo
    camera.position.set(headPos.x + fx * 0.28, headPos.y + 0.5, headPos.z + fz * 0.28);
    camera.lookAt(headPos.x + fx * 4, headPos.y + 0.3, headPos.z + fz * 4);
    camera.fov += ((eating ? 82 : 76) - camera.fov) * 0.12;
    camera.near = 0.05; cam.look.set(headPos.x, 0.5, headPos.z);
  } else {
    camera.near = 0.1;
    let tFov = eating ? 62 : 55;
    if (mode === 'hombro') {
      // 1ª persona elevada y algo atrás: se ve la cabeza y el cuerpo (referencia visual estable)
      _desired.set(headPos.x - fx * 2.6, 2.3, headPos.z - fz * 2.6); _lookTarget.set(headPos.x + fx * 4.5, 0.3, headPos.z + fz * 4.5); tFov = 70;
    } else if (mode === 'tercera') {
      _desired.set(headPos.x - fx * 7, 9, headPos.z - fz * 7); _lookTarget.set(headPos.x + fx * 2, 0.5, headPos.z + fz * 2);
    } else if (mode === 'alejada') {
      _desired.set(headPos.x - fx * (11 + 6 * k), 15 + 8 * k, headPos.z - fz * (11 + 6 * k)); _lookTarget.set(headPos.x + fx * 3, 0, headPos.z + fz * 3); tFov = 55;
    } else if (mode === 'cenital') {
      _desired.set(headPos.x, 20 + 14 * k, headPos.z + 1.2); _lookTarget.set(headPos.x, 0, headPos.z); tFov = 55;
    } else if (mode === 'fija') {
      // Encuadra el tablero completo (según FOV y proporción de pantalla) desde un ángulo oblicuo fijo: no gira ni sigue a la serpiente
      tFov = 45;
      const R = GRID * 0.76, d = R / Math.tan(THREE.MathUtils.degToRad(tFov / 2)) / Math.min(1, camera.aspect * 0.8);
      _desired.set(0, d * 0.82, d * 0.57); _lookTarget.set(0, 0, 0);
    } else { // orbital: gira despacio alrededor de la cabeza
      const a = now * 0.0004;
      _desired.set(headPos.x + Math.cos(a) * 9, 6 + 3 * k, headPos.z + Math.sin(a) * 9); _lookTarget.set(headPos.x, 0.4, headPos.z); tFov = 58;
    }
    camera.position.lerp(_desired, 1 - Math.exp(-dt * 5));
    cam.look.lerp(_lookTarget, 1 - Math.exp(-dt * (mode === 'fija' ? 4 : 7)));
    camera.lookAt(cam.look);
    camera.fov += (tFov - camera.fov) * 0.1;
  }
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

  // Modo online: el servidor manda; solo se interpola y se dibuja
  if (isOnline()) {
    const dtO = Math.min(0.1, (now - lastAmb) / 1000); lastAmb = now;
    updateOnline(now, dtO);
    ctx.renderer.info.reset(); ctx.composer.render(); updateDebug(now);
    return;
  }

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
  const dtA = Math.min(0.1, (now - lastAmb) / 1000); lastAmb = now;
  updateAmbient(now, dtA);
  updateFauna(now, dtA);
  updateParticles(now);

  ctx.renderer.info.reset();
  ctx.composer.render();
  updateDebug(now);
  adaptQuality(now);
}
