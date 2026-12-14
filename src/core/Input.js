// Entrada: teclado y controles táctiles. Giro tipo tanque (solo izquierda/derecha).
// Los giros se guardan en una cola (máx. 2) que consume un giro por tick, de modo que
// dos pulsaciones rápidas dentro del mismo tick se aplican en orden y ninguna se pierde.
import { state, CAM_NAMES, ZOOM_MIN, ZOOM_MAX } from './State.js';
import { applyTimeOfDay } from '../world/DayNightCycle.js';
import { createSnake, nextLevel } from '../entities/Snake.js';
import { showMenu } from '../ui/Overlays.js';
import { toggleDebug } from './Debug.js';
import { ctx } from '../world/Scene.js';

const MAX_QUEUE = 2;
// La cámara fija mira hacia -Z: arriba de la pantalla = y-1 de la cuadrícula
const DIR_KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };

/** Giro relativo (primera persona): -1 izquierda, 1 derecha, calculado sobre el último rumbo pendiente. */
export function rotateDirection(delta) {
  if (!state.running || state.paused || state.gameOverState || state.online) return;
  const q = state.inputQueue;
  if (q.length >= MAX_QUEUE) return;
  const base = q.length ? q[q.length - 1] : state.dir;
  q.push(delta === -1 ? { x: base.y, y: -base.x } : { x: -base.y, y: base.x });
}

/** Aplica una pulsación según la cámara: fija = 4 direcciones absolutas; primera persona = giros relativos con 2 flechas. */
function applyKey(code) {
  if (state.camMode === 'primera') {
    if (code === 'ArrowLeft' || code === 'KeyA') rotateDirection(-1);
    else if (code === 'ArrowRight' || code === 'KeyD') rotateDirection(1);
  } else if (code in DIR_KEYS) setDirection(...DIR_KEYS[code]);
}

export function setCamera(mode, silent = false) {
  state.camMode = mode; localStorage.setItem('snake3d_cam2', mode);
  document.body.dataset.cam = mode;
  if (state.running) document.body.dataset.play = 'solo';
  applyTimeOfDay(state.timeOfDay, true);   // la niebla depende de la cámara
  document.querySelectorAll('#opt-cam button, #ps-cam button').forEach(b => b.classList.toggle('active', b.dataset.cam === mode));
  const t = document.getElementById('toast');
  if (t && !silent) { t.textContent = '📷 ' + CAM_NAMES[mode]; t.classList.add('show'); clearTimeout(setCamera._t); setCamera._t = setTimeout(() => t.classList.remove('show'), 1600); }
}
export const toggleCamera = () => setCamera(state.camMode === 'fija' ? 'primera' : 'fija');

/** Dirección absoluta (arriba/abajo/izquierda/derecha según la pantalla). Se ignora la inversión de 180°. */
export function setDirection(dx, dy) {
  if (!state.running || state.paused || state.gameOverState || state.online) return;
  const q = state.inputQueue;
  if (q.length >= MAX_QUEUE) return;
  const base = q.length ? q[q.length - 1] : state.dir;
  if ((dx === base.x && dy === base.y) || (dx === -base.x && dy === -base.y)) return;
  q.push({ x: dx, y: dy });
}

function setPaused(p) {
  state.paused = p;
  document.getElementById('pause-overlay').classList.toggle('hidden', !p);
}

export function handleKey(e) {
  // No interferir con los campos de texto del menú (lobby)
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const code = e.code;
  if (code === 'F3') { e.preventDefault(); toggleDebug(); return; }
  if (code in DIR_KEYS || code === 'Space') e.preventDefault();
  if (e.repeat) return; // mantener pulsada una tecla no debe encadenar giros

  if (state.gameOverState) {
    if (code === 'Space') { if (!document.getElementById('level-overlay').classList.contains('hidden')) nextLevel(); else createSnake(); }
    if (code === 'Escape') showMenu();
    return;
  }
  if (!state.running) return;
  if (code === 'Space') { setPaused(!state.paused); return; }
  if (code === 'Escape') { showMenu(); return; }
  if (code === 'KeyC') { toggleCamera(); return; }
  if (state.camMode === 'fija') {
    if (code === 'Equal' || code === 'NumpadAdd') { zoomBy(0.85); return; }
    if (code === 'Minus' || code === 'NumpadSubtract') { zoomBy(1 / 0.85); return; }
  }
  if (state.paused) return;
  applyKey(code);
}

// Pausa automática si se pierde el foco (evita morir al cambiar de pestaña)
export function setupFocusPause() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.running && !state.paused && !state.gameOverState) setPaused(true);
  });
}

export function setupTouch() {
  // Cruceta táctil
  document.querySelectorAll('#dpad button').forEach(b => {
    const [dx, dy] = b.dataset.d.split(',').map(Number);
    b.addEventListener('pointerdown', e => { e.preventDefault(); setDirection(dx, dy); });
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  const cv = ctx.renderer.domElement, ptrs = new Map();
  // Deslizar el dedo = girar; dos dedos = zoom
  let pinch = 0;
  cv.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (ptrs.size === 2) pinch = pinchDist(); });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2 && pinch) { const d = pinchDist(); zoomBy(pinch / d); pinch = d; return; }
    if (ptrs.size === 1 && e.pointerType === 'touch' && !state.online) {
      const dx = p.x - p.x0, dy = p.y - p.y0;
      if (Math.hypot(dx, dy) > 28) {
        if (state.camMode === 'primera') { if (Math.abs(dx) > Math.abs(dy)) rotateDirection(Math.sign(dx)); }
        else Math.abs(dx) > Math.abs(dy) ? setDirection(Math.sign(dx), 0) : setDirection(0, Math.sign(dy));
        p.x0 = p.x; p.y0 = p.y;
      }
    }
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(t, e => { ptrs.delete(e.pointerId); pinch = 0; });
  const pinchDist = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  // Rueda del ratón: zoom
  addEventListener('wheel', e => { if (!state.running || state.online || state.camMode !== 'fija') return; if (e.target.closest?.('.overlay:not(.hidden)') && !state.gameOverState) return; zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: true });

  // Botones ◀ ▶ (primera persona; en online los gestiona OnlineGame)
  for (const [id, d] of [['btn-left', -1], ['btn-right', 1]]) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('pointerdown', e => { e.preventDefault(); rotateDirection(d); });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  for (const [id, f] of [['btn-zoom-in', 0.8], ['btn-zoom-out', 1.25]]) {
    document.getElementById(id)?.addEventListener('pointerdown', e => { e.preventDefault(); if (!state.online && state.camMode === 'fija') zoomBy(f); });
  }
  document.getElementById('btn-cam')?.addEventListener('pointerdown', e => { e.preventDefault(); if (state.running && !state.online) toggleCamera(); });
}

// Zoom libre de la cámara fija; se guarda siempre (persiste entre niveles, partidas y visitas)
export function setZoom(v) {
  state.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v));
  localStorage.setItem('snake3d_zoomv', state.zoom.toFixed(3));
  const sl = document.getElementById('opt-zoom'), ps = document.getElementById('ps-zoom');
  const u = ((ZOOM_MAX - state.zoom) / (ZOOM_MAX - ZOOM_MIN) * 100).toFixed(0);   // 0 = lejos … 100 = cerca
  if (sl) sl.value = u; if (ps) ps.value = u;
}
export function zoomBy(f) { if (state.camMode === 'fija') setZoom(state.zoom * f); }
