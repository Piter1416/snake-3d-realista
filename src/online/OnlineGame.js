// Partida online: render de la arena masiva y de las salas de amigos a partir de snapshots del servidor.
// El cliente solo envía giros; las posiciones llegan por red y se interpolan entre ticks.
// Escena propia: se ocultan los objetos del modo individual y se construye un mundo del tamaño que pida el servidor.
import * as THREE from 'three';
import { ctx, _dummy } from '../world/Scene.js';
import { state } from '../core/State.js';
import { THEMES } from '../world/Maps.js';
import { FLORA, apple } from '../world/Models.js';
import { disposeMat, detailMat } from '../world/Materials.js';
import { SNAKE_TYPES } from '../entities/SnakeTypes.js';
import { createRig, disposeRig, updateRig } from '../entities/SnakeRig.js';
import { playBeep, playMelody } from '../core/Audio.js';
import { network } from '../core/NetworkManager.js';
import { showMenu } from '../ui/Overlays.js';
import { showScreen } from '../ui/Menu.js';

const $ = id => document.getElementById(id);
const SKIN_KEYS = Object.keys(SNAKE_TYPES);
const MAX_PTS = 150;                      // el servidor envía como máximo 140 segmentos por serpiente
const MAX_FOOD = 900;

const on = {
  active: false, mode: 'arena', size: 31, tickMs: 120, world: null, worldKey: '',
  snakes: new Map(), snapTick: -1, me: null, focusId: null, hidden: [], board: [], food: new Float32Array(0), foodN: 0, foodMesh: null,
  cam: { init: false, yaw: 0, look: new THREE.Vector3(), pos: new THREE.Vector3() },
  sunBase: new THREE.Vector3(), moonBase: new THREE.Vector3(), lastSun: new THREE.Vector3(), lastMoon: new THREE.Vector3(),
  last: { score: 0 }, pingTimer: 0, others: [], deadShown: false, endShown: false,
};
export const isOnline = () => on.active;

// ── Conexión ────────────────────────────────────────────────────
export function serverUrl() { return ($('mp-url')?.value || '').trim() || (import.meta.env.VITE_WS_URL || 'ws://localhost:8080'); }

export async function ensureConnected() {
  if (network.connected) return;
  await network.connect(serverUrl());
}
export const mySkin = () => Math.max(0, SKIN_KEYS.indexOf(state.snakeType));
export const myName = () => ($('mp-name')?.value || '').trim() || 'Jugador';

export async function joinArena() {
  await ensureConnected();
  network.send({ t: 'arena', name: myName(), skin: mySkin() });
}

// ── Mundo ───────────────────────────────────────────────────────
function cloneTex(t, rep) { if (!t) return null; const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rep, rep); return c; }

function buildWorld(size) {
  const th = THEMES[state.currentTheme] || THEMES.bosque, half = size / 2, g = new THREE.Group();
  const own = [];                                    // materiales propios (se liberan al reconstruir)

  const gm = ctx.floorMat.clone(); gm.map = cloneTex(ctx.floorMat.map, size / 3); gm.normalMap = cloneTex(ctx.floorMat.normalMap, size / 3); own.push(gm);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), gm);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);

  const R = size * 0.5 + 150, om = ctx.outerMat.clone(); om.map = cloneTex(ctx.outerMat.map, 30 * R / 95); om.normalMap = cloneTex(ctx.outerMat.normalMap, 30 * R / 95); own.push(om);
  const outer = new THREE.Mesh(new THREE.CircleGeometry(R, 64), om);
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; outer.receiveShadow = true; g.add(outer);

  // Muros perimetrales con refuerzo de roca
  const h = 0.9, t = 0.6;
  for (const w of [{ p: [0, -half - t / 2], s: [size + t * 2, t] }, { p: [0, half + t / 2], s: [size + t * 2, t] }, { p: [-half - t / 2, 0], s: [t, size] }, { p: [half + t / 2, 0], s: [t, size] }]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w.s[0], h, w.s[1]), ctx.wallMat);
    m.position.set(w.p[0], h / 2, w.p[1]); m.castShadow = m.receiveShadow = true; g.add(m);
  }

  // Vegetación del mapa elegido, repartida en un anillo alrededor del terreno de juego
  const veg = detailMat(); own.push(veg);
  const ring = size / 15, small = new Set(['hierba', 'hierbaAlta', 'flor', 'helecho', 'seta', 'junco']);
  let total = 0;
  for (const v of th.decor || []) {
    const make = FLORA[v.kind]; if (!make || v.kind === 'lantern' || v.kind === 'dune') continue;
    const count = Math.min(Math.round(v.count * ring * (small.has(v.kind) ? 0.7 : 1)), 500);
    if (total + count > 2600) continue;
    total += count;
    const mesh = new THREE.InstancedMesh(make(v.c), veg, count), [dMin, dMax] = v.d, [sMin, sMax] = v.s || [1, 1];
    for (let i = 0; i < count; i++) {
      const side = (Math.random() * 4) | 0, along = (Math.random() * 2 - 1) * (half + dMax * 2), d = half + 1.2 + dMin + Math.random() * (dMax * 2.2 + 3);
      const x = side < 2 ? along : (side === 2 ? -d : d), z = side < 2 ? (side === 0 ? -d : d) : along;
      _dummy.position.set(x, v.y || 0, z); _dummy.rotation.set(0, Math.random() * 6.28, 0);
      _dummy.scale.setScalar(sMin + Math.random() * (sMax - sMin) * 1.2); _dummy.updateMatrix(); mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.castShadow = !small.has(v.kind); mesh.receiveShadow = true; mesh.frustumCulled = false; g.add(mesh);
  }
  // Hierba y flores pequeñas dentro del campo (puramente decorativas)
  for (const [kind, dens, col] of [['hierba', 1 / 9, 0x6fae5a], ['flor', 1 / 45, 0xf2d04a]]) {
    if (!FLORA[kind]) continue;
    const count = Math.min(Math.round(size * size * dens), 2500);
    const mesh = new THREE.InstancedMesh(FLORA[kind](col), veg, count);
    for (let i = 0; i < count; i++) {
      _dummy.position.set((Math.random() - 0.5) * (size - 1), 0, (Math.random() - 0.5) * (size - 1));
      _dummy.rotation.set(0, Math.random() * 6.28, 0); _dummy.scale.setScalar(0.7 + Math.random() * 0.7); _dummy.updateMatrix(); mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.receiveShadow = true; mesh.frustumCulled = false; g.add(mesh);
  }

  // Comida (manzanas instanciadas; el tamaño crece con el valor)
  const fm = detailMat({ roughness: 0.45, emissive: 0x2a0806, emissiveIntensity: 0.6 }); own.push(fm);
  on.foodMesh = new THREE.InstancedMesh(apple(), fm, MAX_FOOD);
  on.foodMesh.count = 0; on.foodMesh.castShadow = true; on.foodMesh.frustumCulled = false; g.add(on.foodMesh);

  g.userData.dispose = () => {
    g.traverse(o => { if (o.geometry && o.geometry !== undefined && !o.userData.shared) o.geometry.dispose(); });
    own.forEach(m => { m.map?.dispose?.(); m.normalMap?.dispose?.(); disposeMat(m); });
  };
  return g;
}

// ── Serpientes remotas ──────────────────────────────────────────
function makeLabel(text, mine) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const c = cv.getContext('2d'); c.font = '700 30px "DM Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(text, 128, 34); c.fillStyle = mine ? '#9be37a' : '#fff'; c.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(3.2, 0.8, 1); sp.renderOrder = 5; return sp;
}

function makeSnake(id, name, skin) {
  const cfg = SNAKE_TYPES[SKIN_KEYS[skin % SKIN_KEYS.length]] || SNAKE_TYPES.cascabel;
  const rig = createRig(cfg, on.world, MAX_PTS);
  const label = id === network.id ? null : makeLabel(name || '', false);
  if (label) on.world.add(label);
  const pool = Array.from({ length: MAX_PTS + 1 }, () => new THREE.Vector3());
  return { id, cfg, rig, label, pool, pts: [], from: new Float32Array(0), to: new Float32Array(0), pos: new Float32Array(0), n: 0, t0: 0, tick: -1 };
}

function removeSnake(e) {
  disposeRig(e.rig, on.world);
  if (e.label) { on.world.remove(e.label); e.label.material.map.dispose(); e.label.material.dispose(); }
}

function retarget(e, seg, now) {
  const n = Math.min(seg.length >> 1, MAX_PTS), half = on.size / 2;
  const to = new Float32Array(n * 2), from = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { to[2 * i] = seg[2 * i] - half + 0.5; to[2 * i + 1] = seg[2 * i + 1] - half + 0.5; }
  if (e.n === 0) from.set(to);
  else for (let i = 0; i < n; i++) { const j = Math.min(i, e.n - 1); from[2 * i] = e.pos[2 * j]; from[2 * i + 1] = e.pos[2 * j + 1]; }
  e.from = from; e.to = to; e.pos = from.slice(); e.n = n; e.t0 = now;
}

function applySnapshot(snap) {
  const now = performance.now();
  on.tickMs = snap.tickMs || on.tickMs;
  const seen = new Set();
  for (const s of snap.snakes) {
    if (!s.seg || s.seg.length < 4) continue;
    seen.add(s.id);
    let e = on.snakes.get(s.id);
    if (!e) { e = makeSnake(s.id, s.n, s.k | 0); on.snakes.set(s.id, e); }
    if (e.tick !== snap.tick) { retarget(e, s.seg, now); e.tick = snap.tick; }
  }
  for (const [id, e] of on.snakes) if (!seen.has(id)) { removeSnake(e); on.snakes.delete(id); }

  // Comida
  const f = snap.food, n = Math.min(f.length / 3, MAX_FOOD), half = on.size / 2;
  if (on.food.length < n * 3) on.food = new Float32Array(MAX_FOOD * 3);
  for (let i = 0; i < n; i++) { on.food[i * 3] = f[i * 3] - half + 0.5; on.food[i * 3 + 1] = f[i * 3 + 1] - half + 0.5; on.food[i * 3 + 2] = f[i * 3 + 2]; }
  on.foodN = n;

  on.me = snap.me || null;
  on.snapTick = snap.tick;
  on.focusId = on.snakes.has(network.id) ? network.id : (on.focusId && on.snakes.has(on.focusId) ? on.focusId : on.snakes.keys().next().value);
  if (on.me && on.me.score > on.last.score) playBeep(660, 0.06, 'sine', 0.1);
  if (on.me) on.last.score = on.me.score;
  on.others = snap.snakes.map(s => ({ id: s.id, x: s.seg?.[0], y: s.seg?.[1] }));
  drawHud();
}

// Convierte el snapshot de sala (comida en pares, sin valor) al formato de la arena
function normalizeRoom(m) {
  const food = []; for (let i = 0; i < m.food.length; i += 2) food.push(m.food[i], m.food[i + 1], 1);
  const snakes = m.snakes.filter(s => s.alive && s.seg.length >= 4).map(s => ({ id: s.id, n: s.n, k: s.k, sc: s.score, len: s.seg.length / 2, seg: s.seg }));
  const mine = m.snakes.find(s => s.id === network.id);
  on.board = m.snakes.slice().sort((a, b) => b.score - a.score).map(s => ({ id: s.id, name: s.n, score: s.score, alive: s.alive }));
  return { tick: m.tick, tickMs: m.tickMs, snakes, food, me: mine ? { alive: mine.alive, score: mine.score, len: mine.seg.length / 2, kills: 0 } : null };
}

// ── Entrada / salida ────────────────────────────────────────────
function enter(mode, size, tickMs) {
  if (on.active) return;
  on.active = true; on.mode = mode; on.size = size; on.tickMs = tickMs; on.deadShown = on.endShown = false; on.last.score = 0; on.snapTick = -1; on.focusId = null; on.cam.init = false;
  state.running = false; state.inMenu = false; state.online = true;
  const key = state.currentTheme + '|' + size;
  if (on.worldKey !== key) { if (on.world) { ctx.scene.remove(on.world); on.world.userData.dispose(); } on.world = buildWorld(size); on.worldKey = key; }
  // Oculta lo del modo individual (menos luces y cielo)
  on.hidden = [];
  ctx.scene.children.forEach(c => { if (!c.isLight && c !== ctx.sky && c !== on.world && c.visible) { c.visible = false; on.hidden.push(c); } });
  ctx.scene.add(on.world);
  if (ctx.headLight) ctx.headLight.visible = false;
  const sc = ctx.sunLight.shadow.camera;
  Object.assign(sc, { left: -24, right: 24, top: 24, bottom: -24, far: 110 }); sc.updateProjectionMatrix();
  Object.assign(ctx.moonLight.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 110 }); ctx.moonLight.shadow.camera.updateProjectionMatrix();
  ctx.scene.add(ctx.sunLight.target, ctx.moonLight.target);
  on.sunBase.copy(ctx.sunLight.position); on.moonBase.copy(ctx.moonLight.position); on.lastSun.copy(on.sunBase); on.lastMoon.copy(on.moonBase);
  ctx.camera.far = 320; ctx.camera.clearViewOffset(); ctx.camera.updateProjectionMatrix();

  $('menu').classList.add('hidden');
  for (const id of ['hud', 'pause-overlay', 'gameover-overlay', 'online-dead']) $(id).classList.add('hidden');
  $('online-hud').classList.remove('hidden');
  $('ol-mode').textContent = mode === 'arena' ? 'Arena masiva' : 'Sala ' + (on.roomCode || '');
  playMelody('start');
  clearInterval(on.pingTimer); on.pingTimer = setInterval(() => network.ping(), 2000);
  drawHud();
}

export function exitOnline(screen = 'main', leave = true) {
  if (!on.active) return;
  on.active = false; state.online = false;
  clearInterval(on.pingTimer);
  if (leave) network.leaveRoom();
  for (const e of on.snakes.values()) removeSnake(e);
  on.snakes.clear();
  if (on.world) ctx.scene.remove(on.world);
  on.hidden.forEach(c => { c.visible = true; }); on.hidden = [];
  ctx.scene.remove(ctx.sunLight.target, ctx.moonLight.target);
  ctx.sunLight.position.copy(on.sunBase); ctx.sunLight.target.position.set(0, 0, 0); ctx.moonLight.target.position.set(0, 0, 0);
  if (ctx.headLight) ctx.headLight.visible = true;
  ctx.sky.position.set(0, 0, 0);
  const sc = ctx.sunLight.shadow.camera; Object.assign(sc, { left: -14, right: 14, top: 14, bottom: -14, far: 70 }); sc.updateProjectionMatrix();
  Object.assign(ctx.moonLight.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 70 }); ctx.moonLight.shadow.camera.updateProjectionMatrix();
  ctx.camera.far = 200; ctx.camera.updateProjectionMatrix(); ctx.camera.fov = 55;
  for (const id of ['online-hud', 'online-dead']) $(id).classList.add('hidden');
  if (!('ontouchstart' in window || navigator.maxTouchPoints > 0)) $('touch-controls').classList.add('hidden');
  state.inMenu = true; state.running = false;
  showMenu(); if (screen !== 'main') showScreen(screen);
}

// ── Mensajes de red ─────────────────────────────────────────────
network.onMessage(m => {
  switch (m.t) {
    case 'arena': enter('arena', m.size, m.tickMs); break;
    case 'start': enter('room', m.grid, 140); break;
    case 'room': on.roomCode = m.code; if (on.active && on.mode === 'room') $('ol-mode').textContent = 'Sala ' + m.code; break;
    case 'asnap': if (on.active && on.mode === 'arena') applySnapshot(m); break;
    case 'snap': if (on.active && on.mode === 'room') { if (m.tick !== on.snapTick) applySnapshot(normalizeRoom(m)); } break;
    case 'lb': if (on.active) { on.board = m.board; $('ol-players').textContent = `Arena ${m.shard} · ${m.players} jugadores`; drawBoard(); } break;
    case 'pong': if (on.active) $('ol-ping').textContent = Math.round(network.latency) + ' ms'; break;
    case 'dead': if (on.active && on.mode === 'arena') showDead(m); break;
    case 'end': if (on.active && on.mode === 'room') showEnd(m); break;
    case 'error': if (on.active) $('ol-mode').textContent = '⚠ ' + m.msg; break;
  }
});
network.onStatus(s => {
  if (s === 'closed' && on.active) { exitOnline('multi', false); setTimeout(() => { const st = $('mp-status'); if (st) st.textContent = 'Se perdió la conexión con el servidor.'; }, 50); }
});

// ── HUD ─────────────────────────────────────────────────────────
function drawHud() {
  const me = on.me;
  $('ol-score').textContent = me ? me.score : 0; $('ol-len').textContent = me ? me.len : 0; $('ol-kills').textContent = me?.kills ?? 0;
  $('ol-kills-row').style.display = on.mode === 'arena' ? '' : 'none';
  if (on.mode === 'room') drawBoard();
  drawMinimap();
}

function drawBoard() {
  const ul = $('ol-board'); const rows = on.board.slice(0, 10);
  ul.innerHTML = rows.map((r, i) => `<li class="${r.id === network.id ? 'me' : ''}${r.alive === false ? ' dead' : ''}"><i>${i + 1}</i><span>${(r.name || '').replace(/</g, '&lt;')}${r.bot ? ' 🤖' : ''}</span><b>${r.score}</b></li>`).join('');
}

function drawMinimap() {
  const cv = $('ol-map'), c = cv.getContext('2d'), W = cv.width, k = W / on.size;
  c.clearRect(0, 0, W, W); c.fillStyle = 'rgba(10,22,18,.6)'; c.fillRect(0, 0, W, W);
  for (const o of on.others) { if (o.x === undefined) continue; c.fillStyle = o.id === network.id ? '#9be37a' : '#ff8a6a'; const r = o.id === network.id ? 3.2 : 1.8; c.fillRect(o.x * k - r / 2, o.y * k - r / 2, r, r); }
  const me = on.snakes.get(network.id) || on.snakes.get(on.focusId);
  if (me && me.n) { const R = 26 * k; c.strokeStyle = 'rgba(255,255,255,.35)'; c.strokeRect((me.to[0] + on.size / 2 - 0.5) * k - R, (me.to[1] + on.size / 2 - 0.5) * k - R, R * 2, R * 2); }
}

function showDead(m) {
  on.deadShown = true;
  $('od-title').textContent = '💀 Has caído';
  $('od-body').innerHTML = `<p>Puntos: <b>${m.score}</b></p><p>Longitud máxima: <b>${m.len}</b></p><p>Eliminaciones: <b>${m.kills}</b></p>`;
  $('od-again').textContent = 'Reaparecer'; $('od-again').dataset.act = 'respawn';
  $('online-dead').classList.remove('hidden');
  playMelody('gameover');
}

function showEnd(m) {
  on.endShown = true;
  const sorted = m.scores.slice().sort((a, b) => (b.alive ? 1 : 0) - (a.alive ? 1 : 0) || b.score - a.score);
  const win = sorted.find(s => s.alive) || sorted[0];
  $('od-title').textContent = win?.id === network.id ? '🏆 ¡Ganaste!' : '🏁 Fin de la partida';
  $('od-body').innerHTML = sorted.map((s, i) => `<p>${i + 1}. ${(s.name || '').replace(/</g, '&lt;')}${s.id === network.id ? ' (tú)' : ''}: <b>${s.score}</b>${s.alive ? ' 👑' : ''}</p>`).join('');
  $('od-again').textContent = 'Volver a la sala'; $('od-again').dataset.act = 'lobby';
  $('online-dead').classList.remove('hidden');
  playMelody('start');
}

// ── Entrada de usuario ──────────────────────────────────────────
function turn(d) { if (on.active && !on.deadShown && !on.endShown) network.sendInput(d); }
addEventListener('keydown', e => {
  if (!on.active) return;
  const t = e.target?.tagName; if (t === 'INPUT' || t === 'TEXTAREA') return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); if (!e.repeat) turn(-1); }
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); if (!e.repeat) turn(1); }
  else if (e.code === 'Escape') exitOnline('main', true);
  else if (e.code === 'Space' && on.deadShown && on.mode === 'arena') { e.preventDefault(); $('od-again').click(); }
});
export function setupOnlineInput() {
  for (const [id, d] of [['btn-left', -1], ['btn-right', 1]]) $(id).addEventListener('pointerdown', e => { if (on.active) { e.preventDefault(); turn(d); } });
  // Móvil: tocar la mitad izquierda/derecha de la pantalla también gira
  ctx.renderer.domElement.addEventListener('pointerdown', e => { if (on.active && e.pointerType === 'touch') turn(e.clientX < innerWidth / 2 ? -1 : 1); });
  $('od-again').addEventListener('click', e => {
    $('online-dead').classList.add('hidden');
    if (e.currentTarget.dataset.act === 'respawn') { on.deadShown = false; on.last.score = 0; network.send({ t: 'respawn' }); }
    else exitOnline('multi', false);
  });
  $('od-menu').addEventListener('click', () => exitOnline('main', true));
  $('ol-exit').addEventListener('click', () => exitOnline('main', true));
}

// ── Frame ───────────────────────────────────────────────────────
const _look = new THREE.Vector3(), _want = new THREE.Vector3();
export function updateOnline(now, dt) {
  const { camera } = ctx;
  // Serpientes: interpolación entre snapshots y reconstrucción del tubo
  for (const e of on.snakes.values()) {
    const t = Math.min(1, (now - e.t0) / on.tickMs), n = e.n, y = e.cfg.radius + 0.03;
    for (let i = 0; i < n; i++) {
      e.pos[2 * i] = e.from[2 * i] + (e.to[2 * i] - e.from[2 * i]) * t;
      e.pos[2 * i + 1] = e.from[2 * i + 1] + (e.to[2 * i + 1] - e.from[2 * i + 1]) * t;
    }
    e.pts.length = 0;
    for (let i = 0; i < n; i++) e.pts.push(e.pool[i].set(e.pos[2 * i], y, e.pos[2 * i + 1]));
    updateRig(e.rig, e.pts, now / 1000, 1, 0);
    if (e.label) e.label.position.set(e.pos[0], 1.5 + e.cfg.radius, e.pos[1]);
  }

  // Comida con ligero balanceo
  if (on.foodMesh) {
    const m = on.foodMesh, tt = now / 1000;
    for (let i = 0; i < on.foodN; i++) {
      const v = on.food[i * 3 + 2], s = 0.85 + Math.min(v, 8) * 0.14;
      _dummy.position.set(on.food[i * 3], 0.05 + Math.sin(tt * 2 + i) * 0.04, on.food[i * 3 + 1]);
      _dummy.rotation.set(0, tt * 0.8 + i, 0); _dummy.scale.setScalar(s); _dummy.updateMatrix(); m.setMatrixAt(i, _dummy.matrix);
    }
    m.count = on.foodN; m.instanceMatrix.needsUpdate = true;
  }

  // Cámara de seguimiento suavizada (misma lógica que el modo individual, algo más alejada)
  const f = on.snakes.get(on.focusId);
  if (f && f.n >= 2) {
    const hx = f.pos[0], hz = f.pos[1], dx = f.pos[0] - f.pos[2], dz = f.pos[1] - f.pos[3];
    const ty = Math.atan2(dx, dz), c = on.cam;
    if (!c.init) { c.init = true; c.yaw = ty; c.look.set(hx, 0.5, hz); camera.position.set(hx - Math.sin(ty) * 8, 11, hz - Math.cos(ty) * 8); }
    let d = ty - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * (1 - Math.exp(-dt * 3));
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    _want.set(hx - fx * 8, 11, hz - fz * 8); camera.position.lerp(_want, 1 - Math.exp(-dt * 5));
    _look.set(hx + fx * 2.5, 0.5, hz + fz * 2.5); c.look.lerp(_look, 1 - Math.exp(-dt * 7));
    camera.lookAt(c.look);
    c.pos.set(hx, 0, hz);
  }
  if (camera.fov !== 62) { camera.fov += (62 - camera.fov) * 0.1; camera.updateProjectionMatrix(); }

  // El cielo y las sombras siguen a la cámara/jugador (DayNightCycle los coloca respecto al origen)
  ctx.sky.position.copy(camera.position);
  const sun = ctx.sunLight, moon = ctx.moonLight, c = on.cam.pos;
  if (sun.position.distanceToSquared(on.lastSun) > 1e-6) on.sunBase.copy(sun.position);
  if (moon.position.distanceToSquared(on.lastMoon) > 1e-6) on.moonBase.copy(moon.position);
  sun.target.position.copy(c); moon.target.position.copy(c);
  sun.position.copy(on.sunBase).add(c); moon.position.copy(on.moonBase).add(c);
  on.lastSun.copy(sun.position); on.lastMoon.copy(moon.position);
}
