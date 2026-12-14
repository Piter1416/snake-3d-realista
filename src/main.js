// Punto de entrada: inicializa escena, UI, eventos y arranca el bucle.
import './ui/styles.css';
import { state } from './core/State.js';
import { initScene, onResize, ctx } from './world/Scene.js';
import { applyTheme, THEMES } from './world/Maps.js';
import { initSky } from './world/DayNightCycle.js';
import { initParticles } from './entities/Particles.js';
import { warmPreys } from './entities/Food.js';
import { handleKey, setupTouch, setupFocusPause } from './core/Input.js';
import { setupUI } from './ui/Menu.js';
import { setupOnlineInput } from './online/OnlineGame.js';
import { animate } from './core/GameLoop.js';
import { debugSetSnake, buildSnakeRig, startMenuSnake } from './entities/Snake.js';

function showFatalError(err) {
  console.error('[INIT ERROR]', err);
  document.getElementById('loading').classList.add('hidden');
  const box = document.createElement('div');
  box.className = 'overlay';
  box.innerHTML = '<h2>⚠️ Error al iniciar</h2><p style="max-width:480px;text-align:center">' +
    'No se pudo iniciar el juego (¿WebGL disponible?). Revisa la consola del navegador (F12).</p>';
  document.body.appendChild(box);
}

function init() {
  try {
    state.highScore = parseInt(localStorage.getItem('snake3d_highscore') || '0', 10);
    initScene();
    initSky();
    state.timeOfDay = (THEMES[state.currentTheme] || THEMES.bosque).startTime ?? 0.4;
    applyTheme();
    initParticles();
    startMenuSnake();
    warmPreys();

    addEventListener('resize', onResize);
    addEventListener('keydown', handleKey);
    setupTouch();
    setupFocusPause();
    setupUI();
    setupOnlineInput();

    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      document.getElementById('touch-controls').classList.remove('hidden');
    }
    requestAnimationFrame(animate);
  } catch (err) {
    showFatalError(err);
  }
}

init();
if (import.meta.env.DEV) window.__dbg = { ctx, state, debugSetSnake, buildSnakeRig };
