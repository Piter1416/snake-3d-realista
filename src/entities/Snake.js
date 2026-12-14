// Serpiente: lógica por ticks + visual como UN tubo continuo (CatmullRomCurve3).
// La lógica de cuadrícula (segments) es la original; aquí se interpola la posición visual
// de cada punto entre ticks y se reconstruye el tubo cada frame.
import * as THREE from 'three';
import { GRID, state, setGrid, savedGrid } from '../core/State.js';
import { createBoard } from '../world/Scene.js';
import { ctx } from '../world/Scene.js';
import { gridToWorld, spawnFood, clearFood } from './Food.js';
import { spawnEatEffect, spawnParticles } from './Particles.js';
import { playEatSound, playMelody, startBackgroundMusic, createRattleSound } from '../core/Audio.js';
import { updateHUD, gameOver, victory, levelComplete } from '../ui/Overlays.js';
import { SNAKE_TYPES } from './SnakeTypes.js';
import { createRig, disposeRig, updateRig } from './SnakeRig.js';
import { levelConfig, levelGoal, levelGrid, startLength, stageMap, GROUPS, lvlOf, profile, addCoins, addEaten, save } from '../core/Progress.js';
import { buildObstacles, clearObstacles, isObstacle } from './Obstacles.js';
import { useTheme, savedTheme, applyTheme } from '../world/Maps.js';
import { TICK_EASY, TICK_NORMAL, TICK_HARD } from '../core/State.js';

let rig = null;               // { cfg, tube, head, rattle }
let rattleCycle = 0, lastRattleT = -10, lastTrailT = 0;
const _pts = [];

export function currentConfig() {
  return SNAKE_TYPES[state.snakeType] || SNAKE_TYPES.cascabel;
}

/** Altura (Y) del eje del cuerpo: apoyado sobre el suelo. */
function bodyY() { return currentConfig().radius + 0.03; }

function snakePoint(seg) {
  const v = gridToWorld(seg.x, seg.y);
  v.y = bodyY();
  return v;
}

// (Re)crea tubo, cabeza y cascabel según el tipo elegido
export function buildSnakeRig() {
  disposeRig(rig, ctx.scene);
  rig = createRig(currentConfig(), ctx.scene);
}

// Serpiente decorativa del menú (enroscada, con la cámara orbitando)
/** Cambia el tamaño del tablero (temporal, sin tocar tu preferencia) y reconstruye suelo, borde y decorado. */
function ensureGrid(n) {
  if (n === GRID) return;
  setGrid(n, false); createBoard(); applyTheme();
}

export function startMenuSnake() {
  state.inMenu = true;
  ensureGrid(savedGrid());
  clearFood(); clearObstacles(); useTheme(savedTheme());
  buildSnakeRig();
  const o = Math.floor((GRID - 15) / 2);   // el trazado está pensado para 15×15: se centra en tableros mayores
  const path = [[9,6],[8,6],[7,6],[7,7],[7,8],[6,8],[5,8],[5,7],[5,6],[5,5],[4,5],[3,5]].map(([x, y]) => ({ x: x + o, y: y + o }));
  placeSnake(path, { x: 1, y: 0 });
}

/** Serpiente de `len` casillas con la cabeza en el centro mirando a +X; si no cabe en línea recta, el cuerpo se enrosca en filas. */
function coilSegments(len) {
  const c = Math.floor(GRID / 2), x0 = 2, x1 = GRID - 3, segs = [];
  const rows = 1 + Math.max(0, Math.ceil((len - (c - x0 + 1)) / (x1 - x0 + 1)));
  const y0 = Math.max(1, Math.min(c, GRID - 1 - rows));
  for (let x = c; x >= x0 && segs.length < len; x--) segs.push({ x, y: y0 });
  for (let r = 1; segs.length < len; r++) {
    const ltr = r % 2 === 1;
    for (let k = 0; k <= x1 - x0 && segs.length < len; k++) segs.push({ x: ltr ? x0 + k : x1 - k, y: Math.min(GRID - 1, y0 + r) });
  }
  return segs;
}

export function createSnake() {
  // Campaña: el tablero depende del nivel; modo libre: el que elegiste en Opciones
  const campaign = state.mode === 'campaign';
  ensureGrid(campaign ? levelGrid(state.level, state.group) : savedGrid());
  const c = Math.floor(GRID / 2);
  state.segments = campaign ? coilSegments(startLength(state.level, state.group)) : [{ x: c, y: c }];
  state.dir = { x: 1, y: 0 }; state.nextDir = { x: 1, y: 0 }; state.inputQueue = [];
  state.score = 0; state.tickCount = 0;
  state.gameOverState = false; state.paused = false; state.inMenu = false;

  // Dificultad del nivel (campaña) o del modo libre
  const base = TICK_NORMAL;   // la dificultad ya no se elige: va integrada en los niveles (velocidad, presas y obstáculos)
  state.eaten = 0; state.runCoins = 0;
  if (state.mode === 'campaign') {
    const g = state.group, cfg = levelConfig(state.level, g);
    state.goal = levelGoal(state.level, g); state.tickMs = Math.max(cfg.throne ? 34 : 55, Math.round(base * cfg.speed));
    useTheme(stageMap(state.level, g));
    buildObstacles(cfg.obstacles, state.segments[0], new Set(state.segments.map(s => s.x + ',' + s.y)));
  } else {
    state.goal = 0; state.tickMs = base; useTheme(savedTheme()); clearObstacles();
  }
  buildSnakeRig();
  const p = snakePoint(state.segments[0]);
  state.vis = { pos: [p.clone()], prev: [p.clone()], target: [p.clone()], tickStart: performance.now() };
  rig.yaw = Math.PI / 2; // mira hacia +X

  spawnFood();
  updateHUD();
  resetCamera();

  state.running = true;
  state.lastTick = state.lastFrame = state.lastEatTime = performance.now();
  state.accumulated = 0;

  for (const id of ['menu', 'pause-overlay', 'gameover-overlay', 'level-overlay']) document.getElementById(id).classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('difficulty-label').textContent = state.mode === 'campaign' ? (state.group === 'maravillas' ? 'Maravilla ' : 'Nivel ') + state.level : 'Libre';

  document.body.dataset.play = 'solo'; document.body.dataset.cam = state.camMode;
  playMelody('start');
  startBackgroundMusic();
}

function resetCamera() {
  const { camera } = ctx, { dir, vis } = state;
  const h = vis.pos[0];
  camera.position.set(h.x - dir.x * 7, 10, h.z - dir.y * 7);
  camera.lookAt(h.x + dir.x * 2, 0.5, h.z + dir.y * 2);
}

// Fija prev/target de cada punto tras un tick. Cada punto parte de donde terminó el tick anterior
// (su target previo) y el reloj conserva el sobrante del acumulador: el movimiento es continuo
// aunque el tick se procese algo tarde, y al crecer la cola nueva nace en la cola vieja sin saltar.
function retarget(now) {
  const old = state.vis, n = state.segments.length;
  const pos = [], prev = [], target = [];
  for (let i = 0; i < n; i++) {
    const from = old.target[Math.min(i, old.target.length - 1)];
    pos.push(from.clone()); prev.push(from.clone()); target.push(snakePoint(state.segments[i]));
  }
  state.vis = { pos, prev, target, tickStart: now - Math.min(Math.max(state.accumulated, 0), state.tickMs) };
}

// Un tick lógico: mover, colisionar, comer (lógica original sin cambios)
export function step(now) {
  const { segments, food } = state;
  const head = segments[0];
  if (state.inputQueue.length) state.nextDir = state.inputQueue.shift();
  const newHead = { x: head.x + state.nextDir.x, y: head.y + state.nextDir.y };
  state.dir = { ...state.nextDir };

  if (newHead.x < 0 || newHead.x >= GRID || newHead.y < 0 || newHead.y >= GRID) return gameOver('pared');
  if (isObstacle(newHead.x, newHead.y)) return gameOver('obstáculo');
  const willEat = newHead.x === food.x && newHead.y === food.y;
  const toCheck = willEat ? segments : segments.slice(0, -1);
  if (toCheck.some(s => s.x === newHead.x && s.y === newHead.y)) return gameOver('cuerpo');

  segments.unshift(newHead);
  if (willEat) {
    state.score++; state.eaten++; state.lastEatTime = performance.now();
    const coins = state.mode === 'campaign' ? levelConfig(state.level, state.group).coinsPerPrey : 1;
    addCoins(coins); addEaten(); state.runCoins += coins; save();
    playEatSound(state.foodMesh?.userData.key);   // cada presa suena como el animal que es
    if (currentConfig().rattle) createRattleSound({ intensity: 0.5, hits: 6, spacing: 0.08, freq: 5500 });
    spawnEatEffect(gridToWorld(food.x, food.y));
    spawnFood();
    updateHUD();
  } else {
    segments.pop();
  }

  retarget(now);
  state.nextDir = { ...state.dir };
  state.tickCount++;
  if (state.mode === 'campaign' && state.eaten >= state.goal) return levelComplete();
  if (segments.length === GRID * GRID) victory();
}

// Cada frame: interpola puntos, reconstruye el tubo, orienta la cabeza y mueve cola/cascabel
export function updateSnakeVisual(now) {
  if (!rig) return;
  const { vis } = state;
  const t = Math.min(1, (now - vis.tickStart) / state.tickMs);
  for (let i = 0; i < vis.pos.length; i++) vis.pos[i].lerpVectors(vis.prev[i], vis.target[i], t);

  // Puntos de la curva (cabeza → cola); con un solo punto se añade una cola virtual detrás
  _pts.length = 0;
  for (const p of vis.pos) _pts.push(p);
  if (_pts.length === 1) {
    _pts.push(new THREE.Vector3(vis.pos[0].x - state.dir.x * 0.9, vis.pos[0].y, vis.pos[0].z - state.dir.y * 0.9));
  }

  const time = now / 1000;
  const active = state.running && !state.paused;
  rig.head.group.visible = !state.camHideHead;   // en primera persona la cabeza no se dibuja
  const tail = updateRig(rig, _pts, time, active || state.inMenu ? 1 : 0.3, Math.atan2(state.dir.x, state.dir.y));
  const h = vis.pos[0];

  // Cascabel: suena una vez por ciclo de oscilación de la cola (mínimo 1.5 s entre ráfagas)
  if (rig.rattle) {
    const cycle = Math.floor(time * rig.cfg.wiggleSpeed / (Math.PI * 2));
    if (active && cycle !== rattleCycle) {
      rattleCycle = cycle;
      if (time - lastRattleT >= 1.5) { lastRattleT = time; createRattleSound({ intensity: 0.16, hits: 4 }); }
    }
  }

  // Estela de partículas de la serpiente mágica
  if (rig.cfg.trail && active && time - lastTrailT > 0.08) {
    lastTrailT = time;
    const p = vis.pos[Math.floor(Math.random() * vis.pos.length)];
    spawnParticles(p, Math.random() < 0.5 ? rig.cfg.colorHead : rig.cfg.colorTail, 1);
  }

  if (ctx.headLight) { ctx.headLight.position.copy(h); ctx.headLight.position.y += 0.6; }
}

/** Solo desarrollo (alias de placeSnake). */
export function debugSetSnake(segs, dir = { x: 1, y: 0 }) { placeSnake(segs, dir); }

/** Coloca la serpiente en un trazado (menú y pruebas). */
export function placeSnake(segs, dir = { x: 1, y: 0 }) {
  state.segments = segs; state.dir = { ...dir }; state.nextDir = { ...dir };
  const pts = segs.map(snakePoint);
  state.vis = { pos: pts.map(p => p.clone()), prev: pts.map(p => p.clone()), target: pts, tickStart: performance.now() };
}

/** Pasa al siguiente nivel de campaña (tras superar el actual). */
export function nextLevel() {
  // El siguiente del que acabas de jugar (si rejugabas un nivel antiguo, sigues desde ahí; nunca más allá de tu nivel alcanzado)
  state.level = Math.min(GROUPS[state.group].max, state.level + 1, Math.max(state.level, lvlOf(state.group)));
  createSnake();
}
