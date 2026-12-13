// Entrada: teclado y controles táctiles. Giro tipo tanque (solo izquierda/derecha).
import { state } from './State.js';
import { createSnake } from '../entities/Snake.js';
import { showMenu } from '../ui/Overlays.js';
import { toggleDebug } from './Debug.js';

export function rotateDirection(delta) {
  if (!state.running || state.paused || state.gameOverState) return;
  const dir = state.dir;
  const nd = delta === -1 ? { x: dir.y, y: -dir.x } : { x: -dir.y, y: dir.x };
  if (nd.x === -dir.x && nd.y === -dir.y) return; // bloqueo de 180°
  if (nd.x === dir.x && nd.y === dir.y) return;
  state.nextDir = nd;
}

export function handleKey(e) {
  const k = e.key;
  if (k === 'F3') { e.preventDefault(); toggleDebug(); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  if (state.gameOverState) {
    if (k === ' ') createSnake();
    if (k === 'Escape') showMenu();
    return;
  }
  if (!state.running) return;
  if (k === ' ') {
    state.paused = !state.paused;
    document.getElementById('pause-overlay').classList.toggle('hidden', !state.paused);
    return;
  }
  if (k === 'Escape') { showMenu(); return; }
  if (state.paused) return;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') rotateDirection(-1);
  if (k === 'ArrowRight' || k === 'd' || k === 'D') rotateDirection(1);
}

export function setupTouch() {
  for (const [id, d] of [['btn-left', -1], ['btn-right', 1]]) {
    const el = document.getElementById(id);
    if (!el) continue;
    const action = () => rotateDirection(d);
    el.addEventListener('touchstart', e => { e.preventDefault(); action(); }, { passive: false });
    el.addEventListener('click', e => { e.preventDefault(); action(); });
  }
}
