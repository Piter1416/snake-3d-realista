// Menú principal: pantallas, selector de serpiente (con preview 3D), mapas y opciones.
import { state, TICK_EASY, TICK_NORMAL, TICK_HARD, GRID, setGrid } from '../core/State.js';
import { profile, onProfile, isOwned, lockInfo, buy, UNLOCKS, MAX_LEVEL, WONDER_LEVELS, titleFor, levelConfig, levelGoal, levelGrid, stageMap, STAGE_MAPS, WONDER_MAPS, WONDER_ICONS, GROUPS, isThrone, lvlOf, rewardsAt } from '../core/Progress.js';
import { audio, initAudio, stopBackgroundMusic, startBackgroundMusic, setMasterVolume, setMusicOn } from '../core/Audio.js';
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
  b.innerHTML = html + (owned ? '' : `<span class="lk">🔒 ${li.group === 'maravillas' ? 'Maravillas ' : ''}Nv ${li.lvl}${li.cost ? ' · o ' + li.cost + ' 🪙' : ''}</span>`);
  b.addEventListener('click', () => {
    if (owned) { onUse(b); return; }
    if (!li.cost) return toast(`🔒 Se desbloquea al llegar al nivel ${li.lvl}${li.group === 'maravillas' ? ' de las Maravillas' : ''} (ahora ${lvlOf(li.group)})`);
    if (profile.coins < li.cost) return toast(`🪙 Te faltan ${li.cost - profile.coins} monedas`);
    if (armed !== b) { armed = b; b.classList.add('armed'); toast(`Pulsa otra vez para comprarlo ya por ${li.cost} 🪙 (o llega al nivel ${li.lvl} y es gratis)`); setTimeout(() => { if (armed === b) { armed = null; b.classList.remove('armed'); } }, 3000); return; }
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
const sel = { camino: 1, maravillas: 1 };   // nivel elegido en cada grupo
let selGroup = 'camino', mapTab = 'camino';
const syncSel = () => { sel.camino = profile.level; sel.maravillas = Math.min(profile.wlevel, WONDER_LEVELS); };

/** Nombre del jugador: obligatorio antes de jugar. Cada nombre tiene su propio perfil y puntos en el ranking. */
function commitName() {
  const n = $('pl-name').value.trim();
  if (!n) return false;
  if (n !== currentPlayer()) { switchPlayer(n); syncSel(); refreshProfile(); }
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
  sel.camino = Math.max(1, Math.min(sel.camino, lvl));
  sel.maravillas = Math.max(1, Math.min(sel.maravillas, Math.min(profile.wlevel, WONDER_LEVELS)));
  $('btn-play').textContent = `${GROUPS.camino.nombre} · Nivel ${sel.camino}`;
  const wl = Math.min(profile.wlevel, WONDER_LEVELS), wdone = profile.wlevel > WONDER_LEVELS;
  $('lbl-wonders').textContent = wdone ? '¡Las 8 maravillas completadas!' : `Maravilla ${Math.floor((wl - 1) / 5) + 1} de 8 · nivel ${wl} de ${WONDER_LEVELS}`;
  $('lbl-levels').textContent = `${lvl}/${MAX_LEVEL} · ${wdone ? WONDER_LEVELS : wl - 1}/${WONDER_LEVELS}`;
  document.querySelectorAll('#opt-grid button').forEach(b => {
    const ok = isOwned('grids', b.dataset.grid);
    b.classList.toggle('locked', !ok); b.title = ok ? '' : `Se desbloquea en el nivel ${UNLOCKS.grids[b.dataset.grid][0]}`;
  });
}

// ── Mapa de niveles: una serpiente larga cuyo cuerpo lleva los niveles como huevos (empieza en la cola) ──
const XS = [62, 120, 178, 236, 294], ROW_H = 76, GAP = 38, TOP = 40;
const GEOM = { camino: { rows: 2, stages: 10, total: 100 }, maravillas: { rows: 1, stages: 8, total: 40 } };
const eggPos = (n, g) => {
  const G = GEOM[g], i = n - 1, per = G.rows * 5, stage = Math.floor(i / per), r = G.rows === 2 ? Math.floor((i % per) / 5) : 0, gr = stage * G.rows + r, col = i % 5;
  return { x: gr % 2 === 0 ? XS[col] : XS[4 - col], y: TOP + stage * (G.rows * ROW_H + GAP) + GAP + r * ROW_H, gr };
};
const itemLabel = (kind, k) => ({ skins: '🐍 ' + (SNAKE_TYPES[k]?.nombre || k), preys: '🍎 ' + (k === PREY_MIX ? 'Presas surtidas' : PREYS[k]?.nombre), maps: '🗺️ ' + (THEMES[k]?.nombre || k), grids: `📐 Mapa ${k}×${k}` }[kind]);

function buildLevelMap() {
  const g = mapTab, G = GEOM[g], cur = lvlOf(g), wond = g === 'maravillas', H = TOP + G.stages * (G.rows * ROW_H + GAP) + (wond ? 60 : 150);
  document.querySelectorAll('#lv-tabs button').forEach(b => b.classList.toggle('active', b.dataset.g === g));
  const rowsN = G.total / 5, last = eggPos(G.total, g);
  // Cuerpo: recorrido en zigzag por todas las filas; en el camino termina en la cabeza (trono)
  let d = '';
  for (let gr = 0; gr < rowsN; gr++) {
    const a = eggPos(gr * 5 + 1, g), b = eggPos(gr * 5 + 5, g), nx = gr < rowsN - 1 ? eggPos((gr + 1) * 5 + 1, g) : null;
    d += gr === 0 ? `M ${a.x - 34} ${a.y} L ${b.x} ${b.y}` : ` L ${b.x} ${b.y}`;
    if (nx) { const bulge = gr % 2 === 0 ? 338 : 22; d += ` C ${bulge} ${b.y}, ${bulge} ${nx.y}, ${nx.x} ${nx.y}`; }
  }
  const hy = last.y + 84;
  if (!wond) d += ` C 14 ${last.y}, 14 ${hy}, 86 ${hy} L 150 ${hy}`;
  let svg = `<svg viewBox="0 0 360 ${H}" role="group" aria-label="Mapa de niveles">`;
  svg += `<path d="${d}" fill="none" stroke="#173024" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg += `<path d="${d}" fill="none" stroke="#2c5a42" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg += `<path d="${d}" fill="none" stroke="#3f7a58" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" opacity=".7"/>`;
  // Cola (nivel 1): punta afilada con cascabel
  const p1 = eggPos(1, g);
  svg += `<g transform="translate(${p1.x - 40} ${p1.y})"><path d="M10 -13 Q-14 -5 -26 0 Q-14 5 10 13 Z" fill="#2c5a42" stroke="#173024" stroke-width="3"/><ellipse cx="-30" rx="4" ry="3.2" fill="#d8c08a"/><ellipse cx="-37" rx="3.4" ry="2.8" fill="#c8b07a"/></g>`;
  // Etiquetas de cada tramo
  for (let s = 0; s < G.stages; s++) {
    const y = TOP + s * (G.rows * ROW_H + GAP) + 14;
    const name = wond ? `${WONDER_ICONS[s]} ${THEMES[WONDER_MAPS[s]].nombre} · niveles ${s * 5 + 1}–${s * 5 + 5}` : `${THEMES[STAGE_MAPS[s]].nombre} · niveles ${s * 10 + 1}–${s * 10 + 10}`;
    const col = hex((THEMES[wond ? WONDER_MAPS[s] : STAGE_MAPS[s]]).suelo);
    svg += `<text x="180" y="${y}" text-anchor="middle" class="lv-stage" fill="${col}">${name}</text>`;
  }
  const give = n => (wond ? rewardsAt(n + 1, g) : rewardsAt(n, g));
  for (let n = 1; n <= G.total; n++) {
    const { x, y } = eggPos(n, g), th = THEMES[stageMap(n, g)], boss = n % (G.rows * 5) === 0, throne = isThrone(n, g);
    const st = n < cur ? 'done' : n === cur ? 'cur' : 'lock';
    if (throne) {
      // La cabeza de la cobra en su trono: el último nivel
      svg += `<g class="egg throne ${st}" data-lv="${n}" tabindex="0" role="button" aria-label="Trono de la Cobra Rey" transform="translate(180 ${hy})">`;
      svg += `<rect x="-62" y="-52" width="124" height="104" rx="14" fill="#5a3a12" stroke="#e8b830" stroke-width="3"/><rect x="-50" y="-40" width="100" height="80" rx="10" fill="#3a2408"/>`;
      if (st === 'cur') svg += `<ellipse class="ring" rx="70" ry="60"/>`;
      svg += `<ellipse cx="0" cy="-4" rx="46" ry="36" fill="#1f4a34" stroke="#173024" stroke-width="3"/><ellipse cx="0" cy="6" rx="26" ry="24" fill="#2c5a42" stroke="#173024" stroke-width="3"/>`;
      svg += `<ellipse cx="-9" cy="0" rx="4.5" ry="6" fill="#ff3b2e"/><ellipse cx="9" cy="0" rx="4.5" ry="6" fill="#ff3b2e"/><path d="M-6 14 l-2 10 l4 -7 M6 14 l2 10 l-4 -7" stroke="#fff" stroke-width="2.4" fill="#fff"/>`;
      svg += `<text y="-36" text-anchor="middle" font-size="28">👑</text><text y="44" text-anchor="middle" class="lv-n">${st === 'lock' ? '🔒 ' : ''}NIVEL 100</text></g>`;
      continue;
    }
    const rx = boss ? 20 : 16, ry = boss ? 25 : 20;
    const fill = st === 'lock' ? '#2a3a33' : st === 'cur' ? '#ffc94d' : hex(th.suelo);
    svg += `<g class="egg ${st}${boss ? ' boss' : ''}" data-lv="${n}" tabindex="0" role="button" aria-label="Nivel ${n}" transform="translate(${x} ${y})">`;
    if (st === 'cur') svg += `<ellipse class="ring" rx="${rx + 6}" ry="${ry + 6}"/>`;
    svg += `<ellipse rx="${rx}" ry="${ry}" fill="${fill}" stroke="${st === 'lock' ? '#46584f' : '#fff'}" stroke-width="2"/>`;
    if (st === 'done') svg += `<path d="M-10 -3 l4 -5 l3 4 l3 -5 l4 5 l3 -4 l3 5" stroke="#fff" stroke-width="1.6" fill="none" opacity=".75"/>`;   // cascarón roto: ya nació
    svg += `<text y="${st === 'done' ? 12 : 5}" text-anchor="middle" class="lv-n">${st === 'lock' ? '🔒' : n}</text>`;
    if (boss) svg += `<text y="${-ry - 3}" text-anchor="middle" class="lv-crown">${wond ? WONDER_ICONS[Math.floor((n - 1) / 5)] : '👑'}</text>`;
    if (give(n).length) svg += `<text x="${rx - 2}" y="${-ry + 8}" class="lv-gift">🎁</text>`;
    svg += '</g>';
  }
  if (wond) svg += `<text x="${last.x + (last.gr % 2 ? -42 : 42)}" y="${last.y + 8}" text-anchor="middle" font-size="26">🏆</text>`;
  svg += '</svg>';
  $('lv-map').innerHTML = svg;
  selectEgg(Math.max(1, Math.min(sel[g], Math.min(cur, G.total))), g);
  requestAnimationFrame(() => {   // centra la vista en el huevo actual
    const m = $('lv-map'), el = m.querySelector('.egg.cur') || m.querySelector(`.egg[data-lv="${Math.min(cur - 1, G.total)}"]`) || m.querySelector('.egg');
    if (!el) return;
    const mr = m.getBoundingClientRect(), er = el.getBoundingClientRect();
    m.scrollTo({ top: Math.max(0, m.scrollTop + er.top - mr.top - mr.height / 2 + er.height / 2), behavior: 'auto' });
  });
}
function selectEgg(n, g = mapTab) {
  const cur = lvlOf(g), ok = n <= cur, cfg = levelConfig(n, g), wond = g === 'maravillas', th = THEMES[stageMap(n, g)];
  document.querySelectorAll('#lv-map .egg').forEach(e => e.classList.toggle('sel', +e.dataset.lv === n));
  $('lv-card').classList.remove('hidden');
  $('lv-card-title').textContent = cfg.throne ? '👑 El Trono de la Cobra Rey' : `${wond ? 'Maravilla · nivel' : 'Nivel'} ${n}${cfg.boss ? ' 👑 Jefe' : ''} · ${th.nombre}`;
  const rw = (wond ? rewardsAt(n + 1, g) : rewardsAt(n, g)).map(r => itemLabel(r.kind, r.key)).join(', ');
  let info = cfg.throne
    ? '⚠ Nivel extremo: velocidad máxima, 80 presas y un tablero lleno de obstáculos. Se dice que nadie lo ha superado.'
    : `Tablero ${levelGrid(n, g)}×${levelGrid(n, g)} · ${levelGoal(n, g)} presas · ${cfg.obstacles} obstáculos · velocidad ${Math.round(100 / cfg.speed)} %`;
  if (rw) info += `<br>🎁 ${wond ? 'Al superarlo' : 'Al llegar aquí'}: ${rw}`;
  if (!ok) info = `🔒 Bloqueado: supera el ${wond ? 'nivel' : 'nivel'} ${cur} para llegar aquí.<br>` + info;
  $('lv-card-info').innerHTML = info;
  $('lv-go').disabled = !ok; $('lv-go').textContent = ok ? (cfg.throne ? '⚔ Enfrentar a la Cobra Rey' : `Jugar nivel ${n}`) : '🔒 Bloqueado';
  if (ok) sel[g] = n;
}
function setupLevelMap() {
  // Un clic selecciona el huevo; dos clics seguidos (o doble toque) sobre el mismo juegan ese nivel directamente
  let lastEgg = 0, lastT = 0;
  $('lv-map').addEventListener('click', e => {
    const g = e.target.closest?.('.egg'); if (!g) return;
    const n = +g.dataset.lv, now = performance.now();
    selectEgg(n);
    if (n === lastEgg && now - lastT < 450 && !$('lv-go').disabled) { lastEgg = 0; $('lv-go').click(); return; }
    lastEgg = n; lastT = now;
  });
  $('lv-map').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const g = e.target.closest?.('.egg'); if (g) { e.preventDefault(); selectEgg(+g.dataset.lv); } } });
  document.querySelectorAll('#lv-tabs button').forEach(b => b.addEventListener('click', () => { mapTab = b.dataset.g; buildLevelMap(); }));
}

function buildRoadmap() {
  const rows = [];
  for (const [kind, table] of Object.entries(UNLOCKS)) for (const [k, u] of Object.entries(table)) {
    const [lvl, cost] = u, w = u[2] === 'w';
    if (lvl > 1 || cost) rows.push({ w, lvl, text: itemLabel(kind, k) + (cost ? ` · o ${cost} 🪙 ya` : ''), done: isOwned(kind, k) });
  }
  rows.sort((a, b) => a.w - b.w || a.lvl - b.lvl);
  $('pg-sum').innerHTML = `Nivel <b>${profile.level}</b> de ${MAX_LEVEL} · <b>${titleFor(profile.level)}</b> · 🪙 ${profile.coins}. Al llegar a cada nivel se <b>desbloquea gratis</b> su recompensa (o puedes comprarla antes con monedas). Cada presa da monedas; al superar un nivel ganas un bonus.`;
  $('pg-list').innerHTML = rows.map(r => `<li data-lv="${r.w ? '🌍 Mar.' : 'Nv'} ${r.lvl}" class="${r.done ? 'done' : ''}"><span>${r.text}</span></li>`).join('');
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
  syncSel();
  refreshProfile();
  // Al volver al menú tras jugar: las recompensas nuevas ya se pueden usar y "Jugar" apunta a tu nivel actual
  document.addEventListener('menu-shown', () => { syncSel(); buildCards(); updateLabels(); renderStats(); refreshProfile(); });

  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showScreen(b.dataset.go)));
  setupPlayerName(); setupLevelMap();
  const touch = () => navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const start = mode => {
    if (!requireName()) return;
    initAudio(); preview.stop(); preyPreview.stop(); state.mode = mode; state.group = selGroup; state.level = sel[selGroup]; createSnake();
    // En teléfonos no hay rueda ni teclado: antes de empezar se configura zoom, cámara y controles (la partida espera)
    if (touch()) { state.paused = true; $('prestart').classList.remove('hidden'); setCamera(state.camMode, true); }
  };
  $('ps-go').addEventListener('click', () => { $('prestart').classList.add('hidden'); state.paused = false; state.lastTick = performance.now(); });
  $('btn-play').addEventListener('click', () => { selGroup = 'camino'; start('campaign'); });
  $('btn-wonders').addEventListener('click', () => { selGroup = 'maravillas'; start('campaign'); });
  $('btn-free').addEventListener('click', () => start('free'));
  $('lv-go').addEventListener('click', () => { selGroup = mapTab; start('campaign'); });
  $('btn-next').addEventListener('click', () => nextLevel());
  $('btn-lv-menu').addEventListener('click', () => { $('level-overlay').classList.add('hidden'); syncSel(); showMenu(); refreshProfile(); });

  // Opciones
  $('btn-sound').addEventListener('click', e => {
    audio.soundOn = !audio.soundOn;
    e.currentTarget.textContent = audio.soundOn ? 'ON' : 'OFF';
    if (!audio.soundOn) stopBackgroundMusic(); else if (state.running) startBackgroundMusic();
  });
  $('btn-music').textContent = audio.musicOn ? 'ON' : 'OFF';
  $('btn-music').addEventListener('click', e => { setMusicOn(!audio.musicOn); e.currentTarget.textContent = audio.musicOn ? 'ON' : 'OFF'; });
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
