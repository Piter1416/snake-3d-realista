// HUD y overlays (menú, pausa, fin de partida, victoria).
import { state } from '../core/State.js';
import { stopBackgroundMusic, playMelody, createRattleSound } from '../core/Audio.js';
import { SNAKE_TYPES } from '../entities/SnakeTypes.js';
import { spawnDeathEffect } from '../entities/Particles.js';
import { startMenuSnake } from '../entities/Snake.js';

const $ = id => document.getElementById(id);

export function updateHUD() {
  const s = $('score');
  s.textContent = state.score;
  s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump');
  setTimeout(() => s.classList.remove('bump'), 250);
  $('highscore').textContent = Math.max(state.score, state.highScore);
  $('level').textContent = 1 + Math.floor(state.score / 5);
}

export function showMenu() {
  state.running = false; state.paused = false; state.gameOverState = false;
  stopBackgroundMusic();
  $('menu').classList.remove('hidden');
  for (const id of ['hud', 'pause-overlay', 'gameover-overlay']) $(id).classList.add('hidden');
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.dataset.screen !== 'main'));
  startMenuSnake();
}

function saveRecordIfNeeded() {
  if (state.score > state.highScore) {
    state.highScore = state.score;
    localStorage.setItem('snake3d_highscore', String(state.highScore));
    $('new-record').classList.remove('hidden');
  } else {
    $('new-record').classList.add('hidden');
  }
}

function showGameOverOverlay(title) {
  $('gameover-title').textContent = title;
  $('final-score').textContent = state.score;
  $('final-highscore').textContent = state.highScore;
  $('gameover-overlay').classList.remove('hidden');
}

export function gameOver(reason) {
  state.running = false; state.gameOverState = true;
  stopBackgroundMusic(); playMelody('gameover'); spawnDeathEffect();
  // Ráfaga larga y aguda de cascabel al morir
  if (SNAKE_TYPES[state.snakeType]?.rattle) createRattleSound({ intensity: 0.5, hits: 10, spacing: 0.07, freq: 6500, lfo: 24 });
  saveRecordIfNeeded();
  showGameOverOverlay('💫 FIN DE PARTIDA');
  console.info('[GAME OVER]', reason, state.score);
}

export function victory() {
  state.running = false; state.gameOverState = true;
  stopBackgroundMusic(); playMelody('start');
  saveRecordIfNeeded();
  showGameOverOverlay('🌟 ¡VICTORIA!');
}
