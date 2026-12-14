// Menú principal: pantallas, selector de serpiente (con preview 3D), mapas y opciones.
import { state, TICK_EASY, TICK_NORMAL, TICK_HARD, GRID, setGrid } from '../core/State.js';
import { profile, onProfile, isOwned, lockInfo, buy, UNLOCKS, MAX_LEVEL, titleFor, levelConfig, levelGoal, levelGrid, stageMap, STAGE_MAPS } from '../core/Progress.js';
import { audio, initAudio, stopBackgroundMusic, startBackgroundMusic, setMasterVolume } from '../core/Audio.js';
import { toggleDebug } from '../core/Debug.js';
import { switchPlayer, currentPlayer, allPlayers } from '../core/Progress.js';
import { obstacleName } from '../entities/Obstacles.js';
import { setCamera, setZoom } from '../core/Input.js';
import { createSnake, startMenuSnake, nextLevel } from '../entities/Snake.js';
import { SNAKE_TYPES } from '../entities/SnakeTypes.js';
import { THEMES, selectMap } from '../world/Maps.js';
import { applyTimeOfDay, setTimeListener, formatClock } from '../world/DayNightCycle.js';
import { applyQuality, createBoard } from '../world/Scene.js';
import { applyTheme } from '../world/Maps.js';
import { showMenu } from './Overlays.js';
import { createSnakePreview } from './SnakePreview.js';
import { createPreyPreview } from './PreyPreview.js';
import { PREYS, PREY_MIX } from '../entities/Food.js';
import { network } from '../core/NetworkManager.js';
import { joinArena, ensureConnected, serverUrl, myName, mySkin } from '../online/OnlineGame.js';

const $ = id => document.getElementById(id);
const hex = n => '#' + n.toString(16).padStart(6, '0');
let preview = null, preyPreview = null;

export function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.dataset.screen !== name));
  if (name === 'snakes') preview.start(state.snakeType); else preview.stop();
  if (name === 'food') preyPreview.start(state.foodType); else preyPreview.stop();
  if (name === 'ranking') rankingLoader();
  if (name === 'progress') buildRoadmap();
  if (name === 'levels') buildLevelMap();
  if (name === 'main') refreshProfile();
  if (name === 'arena') $('ar-skin').textContent = SNAKE_TYPES[state.snakeType].nombre;
}

function updateLabels() {
  $('lbl-snake').textContent = SNAKE_TYPES[state.snakeType].nombre;
  $('lbl-map').textContent = THEMES[state.currentTheme].nombre;
  $('lbl-food').textContent = state.foodType === PREY_MIX ? 'Surtido' : (PREYS[state.foodType] || PREYS.manzana).nombre;
}

function renderStats() {
  const c = SNAKE_TYPES[state.snakeType];
  $('snake-stats').innerHTML =
    `<li>Grosor <b>${Math.round(c.radius * 100)}</b></li><li>Cola <b>${c.wiggle >= 1.3 ? 'veloz' : c.wiggle >= 1 ? 'ágil' : 'pesada'}</b></li>` +
    `<li>Cascabel <b>${c.rattle ? 'sí' : 'no'}</b></li><li>Cabeza <b>${c.head === 'triangular' ? 'triangular' : 'redonda'}</b></li>`;
}

let armed = null;   // tarjeta bloqueada a la espera de confirmar la compra

/** Crea una tarjeta; si está bloqueada, un clic informa o compra (con confirmación). */
function makeCard({ kind, key, selected, html, onUse }) {
  const b = document.createElement('button'), owned = isOwned(kind, key), li = UNLOCKS[kind][key] && lockInfo(kind, key);
  b.className = 'card' + (selected && owned ? ' sel' : '') + (owned ? '' : ' locked'); b.dataset.key = key;
  b.innerHTML = html + (owned ? '' : `<span class="lk">🔒 ${li.levelOk ? li.cost + ' 🪙' : 'Nivel ' + li.lvl + (li.cost ? ' · ' + li.cost + ' 🪙' : '')}</span>`);
  b.addEventListener('click', () => {
    if (owned) { onUse(b); return; }
    if (!li.levelOk) return toast(`🔒 Alcanza el nivel ${li.lvl} (ahora ${profile.level})`);
    if (profile.coins < li.cost) return toast(`🪙 Te faltan ${li.cost - profile.coins} monedas`);
    if (armed !== b) { armed = b; b.classList.add('armed'); toast(`Pulsa otra vez para comprar por ${li.cost} 🪙`); setTimeout(() => { if (armed === b) { armed = null; b.classList.remove('armed'); } }, 3000); return; }
    const r = buy(kind, key); toast(r.ok ? '✅ ' + r.msg : r.msg); armed = null;
  });
  return b;
}
function toast(t) {
  const el = $('toast'); el.textContent = t; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 1800);
}

function buildCards() {
  const sl = $('snake-list'), ml = $('map-list'), fl = $('food-list');
  sl.innerHTML = ''; ml.innerHTML = ''; fl.innerHTML = '';
  for (const [key, c] of Object.entries(SNAKE_TYPES)) {
    sl.appendChild(makeCard({ kind: 'skins', key, selected: key === state.snakeType,
      html: `<div class="sw" style="background:linear-gradient(90deg,${hex(c.colorHead)},${hex(c.pattern === 'coral' ? c.accent : c.colorTail)},${hex(c.accent)})"></div><b>${c.nombre}</b>`,
      onUse: b => {
        state.snakeType = key; localStorage.setItem('snake3d_snake', key);
        sl.querySelectorAll('.card').forEach(x => x.classList.toggle('sel', x === b));
        preview.setType(key); renderStats(); updateLabels();
        if (state.inMenu) startMenuSnake();
      } }));
  }
  const foods = [...Object.entries(PREYS), [PREY_MIX, { nombre: 'Surtido', desc: 'Una presa distinta cada vez', color: 0xc9a050 }]];
  for (const [key, f] of foods) {
    fl.appendChild(makeCard({ kind: 'preys', key, selected: key === state.foodType,
      html: `<div class="sw" style="background:${hex(f.color)}"></div><b>${f.nombre}</b><span>${f.desc}</span>`,
      onUse: b => {
        state.foodType = key; localStorage.setItem('snake3d_food', key);
        fl.querySelectorAll('.card').forEach(x => x.classList.toggle('sel', x === b));
        preyPreview.set(key); updateLabels();
      } }));
  }
  for (const [key, m] of Object.entries(THEMES)) {
    ml.appendChild(makeCard({ kind: 'maps', key, selected: key === state.currentTheme,
      html: `<div class="sw" style="background:linear-gradient(90deg,${hex(m.bg)},${hex(m.suelo)},${hex(m.seto)})"></div><b>${m.nombre}</b><span>${m.desc}</span>`,
      onUse: b => { selectMap(key); ml.querySelectorAll('.card').forEach(x => x.classList.toggle('sel', x === b)); updateLabels(); } }));
  }
}

// Perfil, selector de nivel y bloqueos de tamaños de mapa
let selLevel = 1;

/** Nombre del jugador: obligatorio antes de jugar. Cada nombre tiene su propio perfil y puntos en el ranking. */
function commitName() {
  const n = $('pl-name').value.trim();
  if (!n) return false;
  if (n !== currentPlayer()) { switchPlayer(n); selLevel = profile.level; refreshProfile(); }
  return true;
}
export function requireName() {
  if (commitName()) { $('pl-msg').textContent = ''; return true; }
  showScreen('main');
  $('pl-msg').textContent = '⚠ Escribe tu nombre para jugar y salir en el ranking.';
  $('pl-name').classList.add('bad'); $('pl-name').focus();
  return false;
}
function setupPlayerName() {
  const input = $('pl-name');
  input.value = currentPlayer() || localStorage.getItem('snake3d_name') || '';
  if (input.value.trim()) commitName();
  input.addEventListener('input', () => {
    input.classList.remove('bad'); $('pl-msg').textContent = '';
    ['mp-name', 'fr-name'].forEach(id => { $(id).value = input.value; });
  });
  input.addEventListener('change', commitName);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { commitName(); input.blur(); } e.stopPropagation(); });
  ['mp-name', 'fr-name'].forEach(id => $(id).addEventListener('input', () => { input.value = $(id).value; }));
}

function refreshProfile() {
  const lvl = profile.level;
  $('pf-title').textContent = `Nivel ${lvl} · ${titleFor(lvl)}`;
  $('pf-coins').textContent = `🪙 ${profile.coins}`;
  $('pf-bar').style.width = Math.min(100, (lvl - 1) / (MAX_LEVEL - 1) * 100) + '%';
  $('pf-sub').textContent = `Campaña ${lvl}/${MAX_LEVEL} · ${profile.eaten} presas · ${profile.points || 0} puntos`;
  selLevel = Math.max(1, Math.min(selLevel, lvl));
  $('btn-play').textContent = `Campaña · Nivel ${selLevel}`;
  $('lbl-levels').textContent = `Vas por el nivel ${lvl} de ${MAX_LEVEL}`;
  document.querySelectorAll('#opt-grid button').forEach(b => {
    const ok = isOwned('grids', b.dataset.grid);
    b.classList.toggle('locked', !ok); b.title = ok ? '' : `Se desbloquea en el nivel ${UNLOCKS.grids[b.dataset.grid][0]}`;
  });
}

// ── Mapa de niveles: una serpiente larga cuyo cuerpo lleva los 100 niveles como huevos ──
const XS = [62, 120, 178, 236, 294], ROW_H = 76, GAP = 38, TOP = 40;
const eggPos = n => {
  const i = n - 1, stage = Math.floor(i / 10), r = Math.floor((i % 10) / 5), gr = stage * 2 + r, col = i % 5;
  return { x: gr % 2 === 0 ? XS[col] : XS[4 - col], y: TOP + stage * (2 * ROW_H + GAP) + GAP + r * ROW_H, gr };
};
function buildLevelMap() {
  const cur = profile.level, H = TOP + 10 * (2 * ROW_H + GAP) + 30;
  // Cuerpo: recorrido en zigzag por las 20 filas
  let d = '';
  for (let gr = 0; gr < 20; gr++) {
    const a = eggPos(gr * 5 + 1), b = eggPos(gr * 5 + 5), nx = gr < 19 ? eggPos((gr + 1) * 5 + 1) : null;
    d += gr === 0 ? `M ${a.x - 40} ${a.y} L ${b.x} ${b.y}` : ` L ${b.x} ${b.y}`;
    if (nx) { const bulge = gr % 2 === 0 ? 338 : 22; d += ` C ${bulge} ${b.y}, ${bulge} ${nx.y}, ${nx.x} ${nx.y}`; }
  }
  let svg = `<svg viewBox="0 0 360 ${H}" role="group" aria-label="Mapa de niveles">`;
  svg += `<path d="${d}" fill="none" stroke="#173024" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg += `<path d="${d}" fill="none" stroke="#2c5a42" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg += `<path d="${d}" fill="none" stroke="#3f7a58" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" opacity=".7"/>`;
  const p1 = eggPos(1);
  svg += `<g transform="translate(${p1.x - 44} ${p1.y})"><ellipse rx="17" ry="15" fill="#2c5a42" stroke="#173024" stroke-width="3"/><circle cx="3" cy="-6" r="3.2" fill="#ffd966"/><circle cx="3" cy="6" r="3.2" fill="#ffd966"/><circle cx="4" cy="-6" r="1.3"/><circle cx="4" cy="6" r="1.3"/><path d="M-17 0 l-9 0 m5 0 l-4 -3 m4 3 l-4 3" stroke="#e0483c" stroke-width="2" fill="none"/></g>`;
  for (let s = 0; s < 10; s++) {
    const th = THEMES[STAGE_MAPS[s]], y = TOP + s * (2 * ROW_H + GAP) + 14;
    svg += `<text x="180" y="${y}" text-anchor="middle" class="lv-stage" fill="${hex(th.suelo)}">${th.nombre} · niveles ${s * 10 + 1}–${s * 10 + 10}</text>`;
  }
  for (let n = 1; n <= MAX_LEVEL; n++) {
    const { x, y } = eggPos(n), th = THEMES[STAGE_MAPS[Math.floor((n - 1) / 10)]], boss = n % 10 === 0;
    const state_ = n < cur ? 'done' : n === cur ? 'cur' : 'lock', rx = boss ? 20 : 16, ry = boss ? 25 : 20;
    const fill = state_ === 'lock' ? '#2a3a33' : state_ === 'cur' ? '#ffc94d' : hex(th.suelo);
    svg += `<g class="egg ${state_}${boss ? ' boss' : ''}" data-lv="${n}" tabindex="0" role="button" aria-label="Nivel ${n}" transform="translate(${x} ${y})">`;
    if (state_ === 'cur') svg += `<ellipse class="ring" rx="${rx + 6}" ry="${ry + 6}"/>`;
    svg += `<ellipse rx="${rx}" ry="${ry}" fill="${fill}" stroke="${state_ === 'lock' ? '#46584f' : '#fff'}" stroke-width="2"/>`;
    if (state_ === 'done') svg += `<path d="M-10 -3 l4 -5 l3 4 l3 -5 l4 5 l3 -4 l3 5" stroke="#fff" stroke-width="1.6" fill="none" opacity=".75"/>`;   // cascarón roto: ya nació
    svg += `<text y="${state_ === 'done' ? 12 : 5}" text-anchor="middle" class="lv-n">${state_ === 'lock' ? '🔒' : n}</text>`;
    if (boss) svg += `<text y="${-ry - 3}" text-anchor="middle" class="lv-crown">👑</text>`;
    svg += '</g>';
  }
  const pl = eggPos(100);
  svg += `<text x="${pl.x - 40}" y="${pl.y + 8}" text-anchor="middle" font-size="26">🏆</text></svg>`;
  $('lv-map').innerHTML = svg;
  selectEgg(Math.min(selLevel, cur));
  const el = $('lv-map').querySelector(`.egg[data-lv="${cur}"]`);
  if (el) requestAnimationFrame(() => { const m = $('lv-map'); m.scrollTop = Math.max(0, eggPos(cur).y * (m.clientWidth / 360) - m.clientHeight / 2); });
}
function selectEgg(n) {
  const cur = profile.level, ok = n <= cur, cfg = levelConfig(n);
  document.querySelectorAll('#lv-map .egg').forEach(e => e.classList.toggle('sel', +e.dataset.lv === n));
  $('lv-card').classList.remove('hidden');
  $('lv-card-title').textContent = `Nivel ${n}${cfg.boss ? ' 👑 Jefe' : ''} · ${THEMES[stageMap(n)].nombre}`;
  $('lv-card-info').textContent = ok
    ? `Tablero ${levelGrid(n)}×${levelGrid(n)} · ${levelGoal(n)} presas · ${cfg.obstacles} obstáculos · velocidad ${Math.round(100 / cfg.speed)} %`
    : `Bloqueado: supera el nivel ${cur} para llegar aquí.`;
  $('lv-go').disabled = !ok; $('lv-go').textContent = ok ? `Jugar nivel ${n}` : '🔒 Bloqueado';
  if (ok) selLevel = n;
}
function setupLevelMap() {
  $('lv-map').addEventListener('click', e => { const g = e.target.closest?.('.egg'); if (g) selectEgg(+g.dataset.lv); });
  $('lv-map').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const g = e.target.closest?.('.egg'); if (g) { e.preventDefault(); selectEgg(+g.dataset.lv); } } });
}

function buildRoadmap() {
  const rows = [];
  const names = { skins: k => '🐍 ' + SNAKE_TYPES[k].nombre, preys: k => '🍎 ' + (k === PREY_MIX ? 'Presas surtidas' : PREYS[k].nombre), maps: k => '🗺️ ' + THEMES[k].nombre, grids: k => `📐 Mapa ${k}×${k}` };
  for (const [kind, table] of Object.entries(UNLOCKS)) for (const [k, [lvl, cost]] of Object.entries(table)) if (lvl > 1 || cost) rows.push({ lvl, text: names[kind](k) + (cost ? ` · ${cost} 🪙` : ''), done: isOwned(kind, k) });
  rows.sort((a, b) => a.lvl - b.lvl);
  $('pg-sum').innerHTML = `Nivel <b>${profile.level}</b> de ${MAX_LEVEL} · <b>${titleFor(profile.level)}</b> · 🪙 ${profile.coins}. Cada presa da monedas (más en niveles altos); al superar un nivel ganas un bonus. Cada 10 niveles hay un jefe y un mapa nuevo.`;
  $('pg-list').innerHTML = rows.map(r => `<li data-lv="Nv ${r.lvl}" class="${r.done ? 'done' : ''}"><span>${r.text}</span></li>`).join('');
}

// Efecto "magnético": el botón se desplaza un poco hacia el cursor
function setupMagnetic() {
  document.addEventListener('mousemove', e => {
    const b = e.target.closest?.('.btn');
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) / r.width * 8).toFixed(1));
    b.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) / r.height * 6).toFixed(1));
  });
  document.addEventListener('mouseout', e => {
    const b = e.target.closest?.('.btn');
    if (b) { b.style.setProperty('--mx', 0); b.style.setProperty('--my', 0); }
  });
}

// Si lo guardado ya no está disponible (p. ej. perfil nuevo), vuelve a lo primero que sí se posee
function fixLockedSelections() {
  const first = (kind, fallback) => Object.keys(UNLOCKS[kind]).find(k => isOwned(kind, k)) || fallback;
  if (!isOwned('skins', state.snakeType)) state.snakeType = first('skins', 'cascabel');
  if (state.foodType !== 'manzana' && !isOwned('preys', state.foodType)) state.foodType = 'manzana';
  if (!isOwned('maps', state.currentTheme)) { state.currentTheme = 'bosque'; localStorage.setItem('snake3d_theme', 'bosque'); }
  if (!isOwned('grids', GRID)) setGrid(25);
}

export function setupUI() {
  $('build-ver').textContent = 'versión ' + __BUILD__;
  preview = createSnakePreview($('snake-preview'));
  preyPreview = createPreyPreview($('food-preview'));
  fixLockedSelections();
  buildCards(); renderStats(); updateLabels(); setupMagnetic(); refreshProfile();
  onProfile(() => { if (!state.inMenu) return; buildCards(); refreshProfile(); updateLabels(); });
  selLevel = profile.level;
  refreshProfile();

  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showScreen(b.dataset.go)));
  setupPlayerName(); setupLevelMap();
  const touch = () => navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const start = mode => {
    if (!requireName()) return;
    initAudio(); preview.stop(); preyPreview.stop(); state.mode = mode; state.level = selLevel; createSnake();
    // En teléfonos no hay rueda ni teclado: antes de empezar se configura zoom, cámara y controles (la partida espera)
    if (touch()) { state.paused = true; $('prestart').classList.remove('hidden'); setCamera(state.camMode, true); }
  };
  $('ps-go').addEventListener('click', () => { $('prestart').classList.add('hidden'); state.paused = false; state.lastTick = performance.now(); });
  $('btn-play').addEventListener('click', () => start('campaign'));
  $('btn-free').addEventListener('click', () => start('free'));
  $('lv-go').addEventListener('click', () => start('campaign'));
  $('btn-next').addEventListener('click', () => nextLevel());
  $('btn-lv-menu').addEventListener('click', () => { $('level-overlay').classList.add('hidden'); selLevel = profile.level; showMenu(); refreshProfile(); });

  // Opciones
  $('btn-sound').addEventListener('click', e => {
    audio.soundOn = !audio.soundOn;
    e.currentTarget.textContent = audio.soundOn ? 'ON' : 'OFF';
    if (!audio.soundOn) stopBackgroundMusic(); else if (state.running) startBackgroundMusic();
  });
  $('opt-volume').addEventListener('input', e => { initAudio(); setMasterVolume(parseFloat(e.target.value)); });
  const weak = navigator.maxTouchPoints > 0 || (navigator.hardwareConcurrency || 8) <= 4;
  const q0 = localStorage.getItem('snake3d_quality') || (weak ? 'media' : 'alta');
  document.querySelectorAll('.q-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.q === q0);
    b.addEventListener('click', () => {
      applyQuality(b.dataset.q);
      state.autoQuality = false; localStorage.setItem('snake3d_quality_manual', '1'); // elección manual: no tocar más
      document.querySelectorAll('.q-btn').forEach(x => x.classList.toggle('active', x === b));
    });
  });
  applyQuality(q0);
  // Día/noche: automático o manual (slider de hora)
  const slider = $('opt-time'), auto = $('btn-autocycle');
  const syncAuto = () => { auto.textContent = state.autoDayNight ? 'Automático' : 'Manual'; };
  setTimeListener(t => { $('lbl-time').textContent = formatClock(t); if (document.activeElement !== slider) slider.value = (t * 24).toFixed(2); });
  slider.value = (state.timeOfDay * 24).toFixed(2);
  slider.addEventListener('input', () => {
    state.autoDayNight = false; syncAuto();
    state.timeOfDay = parseFloat(slider.value) / 24 % 1;
    applyTimeOfDay(state.timeOfDay, true);
  });
  auto.addEventListener('click', () => { state.autoDayNight = !state.autoDayNight; syncAuto(); });
  document.querySelectorAll('#opt-daylen button').forEach(b => b.addEventListener('click', () => {
    state.dayLength = parseInt(b.dataset.len, 10);
    document.querySelectorAll('#opt-daylen button').forEach(x => x.classList.toggle('active', x === b));
  }));
  $('btn-fps').addEventListener('click', toggleDebug);

  // Cámara y tamaño del mapa
  setCamera(state.camMode, true);
  setZoom(state.zoom);
  const zoomFromSlider = e => setZoom(1.4 - parseFloat(e.target.value) / 100 * 1.1);
  $('opt-zoom').addEventListener('input', zoomFromSlider); $('ps-zoom').addEventListener('input', zoomFromSlider);
  const setPad = p => { state.touchPad = p; localStorage.setItem('snake3d_pad', p); document.body.dataset.pad = p; document.querySelectorAll('#opt-pad button, #ps-pad button').forEach(b => b.classList.toggle('active', b.dataset.pad === p)); };
  setPad(state.touchPad);
  document.querySelectorAll('#opt-pad button, #ps-pad button').forEach(b => b.addEventListener('click', () => setPad(b.dataset.pad)));
  document.querySelectorAll('#ps-cam button').forEach(b => b.addEventListener('click', () => setCamera(b.dataset.cam)));
  document.querySelectorAll('#opt-cam button').forEach(b => b.addEventListener('click', () => setCamera(b.dataset.cam)));
  const gridBtns = document.querySelectorAll('#opt-grid button');
  const syncGrid = () => gridBtns.forEach(b => b.classList.toggle('active', parseInt(b.dataset.grid, 10) === GRID));
  syncGrid();
  gridBtns.forEach(b => b.addEventListener('click', () => {
    const n = parseInt(b.dataset.grid, 10);
    if (n === GRID) return;
    if (!isOwned('grids', n)) return toast(`🔒 Se desbloquea en el nivel ${UNLOCKS.grids[n][0]}`);
    setGrid(n); createBoard(); applyTheme(); startMenuSnake(); syncGrid();
  }));

  setupLobby();

  $('btn-restart').addEventListener('click', () => createSnake());
  $('btn-menu').addEventListener('click', () => showMenu());
}

// ── Online: arena masiva, salas de amigos y ranking ─────────────
const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function setupLobby() {
  const status = $('mp-status'), list = $('mp-players');
  const names = [$('mp-name'), $('fr-name')];
  const saved = localStorage.getItem('snake3d_name') || '';
  names.forEach(n => { n.value = saved; n.addEventListener('input', () => { names.forEach(o => { if (o !== n) o.value = n.value; }); localStorage.setItem('snake3d_name', n.value.trim()); }); });
  $('mp-url').value = localStorage.getItem('snake3d_ws') || import.meta.env.VITE_WS_URL || 'ws://localhost:8080';
  $('mp-url').addEventListener('change', () => localStorage.setItem('snake3d_ws', $('mp-url').value.trim()));
  $('ar-skin').textContent = SNAKE_TYPES[state.snakeType].nombre;
  let room = null;

  const fail = (el, e) => {
    const local = /localhost|127\.0\.0\.1/.test(serverUrl());
    el.textContent = '⚠ ' + e.message + (local ? ' — No hay servidor online configurado: inicia uno con "npm start" en la carpeta server o escribe la dirección del tuyo en ⚙ Servidor.' : '');
  };
  const run = async (el, fn) => { el.textContent = 'Conectando…'; try { await ensureConnected(); el.textContent = ''; fn(); } catch (e) { fail(el, e); } };

  network.onStatus(s => { if (s === 'closed') { room = null; $('mp-start').classList.add('hidden'); $('mp-copy').classList.add('hidden'); list.innerHTML = ''; } });
  network.onMessage(m => {
    if (m.t === 'room') {
      room = m;
      status.textContent = `Sala ${m.code} · ${m.players.length}/${m.max || 8} jugadores`;
      list.innerHTML = m.players.map(p => `<li><b>${esc(p.name)}</b> · ${SNAKE_TYPES[Object.keys(SNAKE_TYPES)[p.skin]]?.nombre || ''}${p.id === m.host ? ' (anfitrión)' : ''}${p.id === network.id ? ' · tú' : ''}</li>`).join('');
      $('mp-start').classList.toggle('hidden', m.host !== network.id || m.started);
      $('mp-copy').classList.remove('hidden');
    } else if (m.t === 'error') { status.textContent = '⚠ ' + m.msg; $('ar-status').textContent = '⚠ ' + m.msg; }
    else if (m.t === 'ranking') renderRanking(m);
  });

  $('ar-play').addEventListener('click', () => { if (!requireName()) return; initAudio(); $('ar-status').textContent = ''; run($('ar-status'), () => joinArena()); });
  $('mp-create').addEventListener('click', () => requireName() && run(status, () => network.createRoom(myName(), mySkin())));
  $('mp-join').addEventListener('click', () => requireName() && run(status, () => network.joinRoom($('mp-code').value.trim(), myName(), mySkin())));
  $('mp-start').addEventListener('click', () => { initAudio(); network.startGame(); });
  $('mp-copy').addEventListener('click', async () => {
    if (!room) return;
    const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('sala', room.code);
    if (!import.meta.env.VITE_WS_URL) u.searchParams.set('ws', serverUrl());
    try { await navigator.clipboard.writeText(u.toString()); status.textContent = 'Enlace copiado: envíaselo a tus amigos.'; } catch { status.textContent = 'Código de sala: ' + room.code; }
  });
  $('mp-connect').addEventListener('click', async () => {
    localStorage.setItem('snake3d_ws', $('mp-url').value.trim());
    $('sv-status').textContent = 'Conectando…';
    try { await ensureConnected(); $('sv-status').textContent = '✅ Conectado al servidor.'; } catch (e) { fail($('sv-status'), e); }
  });

  // Ranking
  let rank = null, tab = 'local';
  const renderLocal = () => {
    const rows = allPlayers(), me = currentPlayer().toLowerCase();
    $('rk-prize').textContent = 'Jugadores de este dispositivo, por puntos (1 punto por presa + bonus de nivel).';
    $('rk-status').textContent = ''; $('rk-champs').textContent = '';
    $('rk-list').innerHTML = rows.length ? rows.map((r, i) => `<li${r.name.toLowerCase() === me ? ' class="me"' : ''}><span>${i + 1}. ${esc(r.name)} · nivel ${r.level}</span><b>${r.points}</b></li>`).join('') : '<li><span>Aún no hay jugadores. Escribe tu nombre y juega.</span></li>';
  };
  const renderRanking = m => {
    rank = m; if (tab === 'local') return renderLocal(); $('rk-status').textContent = '';
    $('rk-prize').innerHTML = `Premio del día (${m.day}): <b>${esc(m.prize)}</b>`;
    const rows = rank[tab] || [];
    $('rk-list').innerHTML = rows.length ? rows.map(r => `<li><span>${esc(r.name)}</span><b>${r.score}</b></li>`).join('') : '<li><span>Aún no hay puntuaciones. ¡Sé el primero!</span></li>';
    $('rk-champs').innerHTML = m.champions?.length ? 'Campeones recientes: ' + m.champions.map(c => `${c.day.slice(5)} <b>${esc(c.name)}</b> (${c.score})`).join(' · ') : '';
  };
  document.querySelectorAll('#rk-tabs button').forEach(b => b.addEventListener('click', () => {
    tab = b.dataset.tab; document.querySelectorAll('#rk-tabs button').forEach(x => x.classList.toggle('active', x === b)); if (tab === 'local') renderLocal(); else if (rank) renderRanking(rank); else rankingLoader();
  }));
  rankingLoader = () => { if (tab === 'local') renderLocal(); else run($('rk-status'), () => network.requestRanking()); };

  // Enlace de invitación: ?sala=CODIGO[&ws=...]
  const q = new URLSearchParams(location.search);
  if (q.get('ws')) { $('mp-url').value = q.get('ws'); localStorage.setItem('snake3d_ws', q.get('ws')); }
  if (q.get('sala')) { $('mp-code').value = q.get('sala').toUpperCase().slice(0, 6); showScreen('multi'); status.textContent = 'Escribe tu nombre y pulsa Unirse.'; }
}
let rankingLoader = () => {};
