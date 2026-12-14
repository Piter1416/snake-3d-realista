// Entrada: teclado y controles táctiles. Giro tipo tanque (solo izquierda/derecha).
// Los giros se guardan en una cola (máx. 2) que consume un giro por tick, de modo que
// dos pulsaciones rápidas dentro del mismo tick se aplican en orden y ninguna se pierde.
import { state, CAM_MODES } from './State.js';
import { createSnake, nextLevel } from '../entities/Snake.js';
import { showMenu } from '../ui/Overlays.js';
import { toggleDebug } from './Debug.js';
import { applyTimeOfDay } from '../world/DayNightCycle.js';

const MAX_QUEUE = 2;
const TURN_KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };

export function rotateDirection(delta) {
  if (!state.running || state.paused || state.gameOverState) return;
  const q = state.inputQueue;
  if (q.length >= MAX_QUEUE) return;
  // El giro se calcula sobre el último rumbo pendiente, no sobre el actual
  const base = q.length ? q[q.length - 1] : state.dir;
  q.push(delta === -1 ? { x: base.y, y: -base.x } : { x: -base.y, y: base.x });
}

export function cycleCamera() {
  const keys = Object.keys(CAM_MODES);
  setCamera(keys[(keys.indexOf(state.camMode) + 1) % keys.length]);
}
export function setCamera(mode, silent = false) {
  state.camMode = mode; localStorage.setItem('snake3d_cam', mode);
  applyTimeOfDay(state.timeOfDay, true);   // la niebla depende de la cámara (la fija ve todo el mapa)
  const t = document.getElementById('toast');
  if (t && !silent) { t.textContent = '📷 ' + CAM_MODES[mode]; t.classList.add('show'); clearTimeout(setCamera._t); setCamera._t = setTimeout(() => t.classList.remove('show'), 1400); }
  document.querySelectorAll('#opt-cam button').forEach(b => b.classList.toggle('active', b.dataset.cam === mode));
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
  if (code in TURN_KEYS || code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown') e.preventDefault();
  if (e.repeat) return; // mantener pulsada una tecla no debe encadenar giros

  if (state.gameOverState) {
    if (code === 'Space') { if (!document.getElementById('level-overlay').classList.contains('hidden')) nextLevel(); else createSnake(); }
    if (code === 'Escape') showMenu();
    return;
  }
  if (!state.running) return;
  if (code === 'Space') { setPaused(!state.paused); return; }
  if (code === 'Escape') { showMenu(); return; }
  if (code === 'KeyC') { cycleCamera(); return; }
  if (state.paused) return;
  if (code in TURN_KEYS) rotateDirection(TURN_KEYS[code]);
}

// Pausa automática si se pierde el foco (evita morir al cambiar de pestaña)
export function setupFocusPause() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.running && !state.paused && !state.gameOverState) setPaused(true);
  });
}

export function setupTouch() {
  const cb = document.getElementById('btn-cam');
  if (cb) cb.addEventListener('pointerdown', e => { e.preventDefault(); if (state.running) cycleCamera(); });
  for (const [id, d] of [['btn-left', -1], ['btn-right', 1]]) {
    const el = document.getElementById(id);
    if (!el) continue;
    // pointerdown responde antes que click y sirve para ratón, táctil y lápiz
    el.addEventListener('pointerdown', e => { e.preventDefault(); rotateDirection(d); });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
}
