// HUD y overlays (menú, pausa, fin de partida, victoria).
import { state } from '../core/State.js';
import { stopBackgroundMusic, playMelody, createRattleSound } from '../core/Audio.js';
import { SNAKE_TYPES } from '../entities/SnakeTypes.js';
import { spawnDeathEffect } from '../entities/Particles.js';
import { startMenuSnake } from '../entities/Snake.js';
import { profile, completeLevel, GROUPS, levelConfig, lvlOf, UNLOCKS, titleFor, save, addCoins } from '../core/Progress.js';
import { SNAKE_TYPES as ST } from '../entities/SnakeTypes.js';
import { THEMES } from '../world/Maps.js';
import { PREYS } from '../entities/Food.js';

const $ = id => document.getElementById(id);

export function updateHUD() {
  const s = $('score');
  s.textContent = state.score;
  s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump');
  setTimeout(() => s.classList.remove('bump'), 250);
  $('highscore').textContent = Math.max(state.score, state.highScore);
  const camp = state.mode === 'campaign';
  $('level').textContent = camp ? state.level : '∞';
  $('hud-goal').style.display = camp ? '' : 'none';
  $('goal').textContent = state.eaten + '/' + state.goal;
  $('hud-coins').textContent = profile.coins;
}

export function showMenu() {
  state.running = false; state.paused = false; state.gameOverState = false;
  stopBackgroundMusic();
  $('menu').classList.remove('hidden');
  for (const id of ['hud', 'pause-overlay', 'gameover-overlay', 'level-overlay', 'prestart']) $(id).classList.add('hidden');
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.dataset.screen !== 'main'));
  document.body.dataset.play = '';
  startMenuSnake();
  document.dispatchEvent(new Event('menu-shown'));   // el menú se vuelve a sincronizar con el perfil (recompensas, nivel actual)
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
  showGameOverOverlay(state.mode === 'campaign' ? `💫 Nivel ${state.level}: ${reason === 'obstáculo' ? 'chocaste con un obstáculo' : 'fin del intento'}` : '💫 FIN DE PARTIDA');
  $('final-coins').textContent = '+' + state.runCoins;
  $('btn-restart').textContent = state.mode === 'campaign' ? 'Reintentar nivel' : 'Reintentar';
  console.info('[GAME OVER]', reason, state.score);
}

export function victory() {
  state.running = false; state.gameOverState = true;
  stopBackgroundMusic(); playMelody('start');
  saveRecordIfNeeded();
  showGameOverOverlay('🌟 ¡VICTORIA!');
}

const itemName = (kind, key) => ({ skins: ST[key]?.nombre, preys: key === 'mix' ? 'Presas surtidas' : PREYS[key]?.nombre, maps: THEMES[key]?.nombre, grids: `Mapa ${key}×${key}` }[kind] || key);
const kindIcon = { skins: '🐍', preys: '🍎', maps: '🗺️', grids: '📐' };

/** Nivel de campaña superado: recompensa, desbloqueos y paso al siguiente. */
export function levelComplete() {
  state.running = false; state.gameOverState = true;
  stopBackgroundMusic(); playMelody('start');
  const g = state.group, cfg = levelConfig(state.level, g), wond = g === 'maravillas';
  const bonus = cfg.bonus * (cfg.boss ? 2 : 1);
  addCoins(bonus);
  const unlocked = completeLevel(state.level, state.segments.length, g);
  const last = state.level >= GROUPS[g].max;
  $('lv-title').textContent = cfg.throne ? '👑 ¡Increíble! Derrotaste a la Cobra Rey' : last ? (wond ? '🌍 ¡Maravillas del Mundo completadas!' : '🏆 ¡Campaña completada!') : `🌟 ¡${wond ? 'Maravilla' : 'Nivel'} ${state.level} superado!`;
  $('lv-body').innerHTML = `<p>Monedas del nivel: <b>+${state.runCoins}</b> · bonus <b>+${bonus}</b></p>` + (wond ? '' : `<p>Título: <b>${titleFor(profile.level)}</b></p>`) +
    (unlocked.length ? '<p class="unl">🎁 ¡Recompensa desbloqueada!</p>' + unlocked.map(u => `<p>${kindIcon[u.kind]} ${itemName(u.kind, u.key)}</p>`).join('') : '');
  $('btn-next').classList.toggle('hidden', last);
  $('level-overlay').classList.remove('hidden');
  updateHUD();
}
