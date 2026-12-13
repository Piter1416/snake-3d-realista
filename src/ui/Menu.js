// Menú principal: pantallas, selector de serpiente (con preview 3D), mapas y opciones.
import { state, TICK_EASY, TICK_NORMAL, TICK_HARD } from '../core/State.js';
import { audio, initAudio, stopBackgroundMusic, startBackgroundMusic, setMasterVolume } from '../core/Audio.js';
import { toggleDebug } from '../core/Debug.js';
import { createSnake, startMenuSnake } from '../entities/Snake.js';
import { SNAKE_TYPES } from '../entities/SnakeTypes.js';
import { THEMES, selectMap } from '../world/Maps.js';
import { applyTimeOfDay, setTimeListener, formatClock } from '../world/DayNightCycle.js';
import { applyQuality } from '../world/Scene.js';
import { showMenu } from './Overlays.js';
import { createSnakePreview } from './SnakePreview.js';
import { createPreyPreview } from './PreyPreview.js';
import { PREYS, PREY_MIX } from '../entities/Food.js';
import { network } from '../core/NetworkManager.js';

const $ = id => document.getElementById(id);
const hex = n => '#' + n.toString(16).padStart(6, '0');
let preview = null, preyPreview = null;

export function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.dataset.screen !== name));
  if (name === 'snakes') preview.start(state.snakeType); else preview.stop();
  if (name === 'food') preyPreview.start(state.foodType); else preyPreview.stop();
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

function buildCards() {
  const sl = $('snake-list'), ml = $('map-list');
  sl.innerHTML = ''; ml.innerHTML = '';
  for (const [key, c] of Object.entries(SNAKE_TYPES)) {
    const b = document.createElement('button');
    b.className = 'card' + (key === state.snakeType ? ' sel' : ''); b.dataset.key = key;
    b.innerHTML = `<div class="sw" style="background:linear-gradient(90deg,${hex(c.colorHead)},${hex(c.pattern === 'coral' ? c.accent : c.colorTail)},${hex(c.accent)})"></div><b>${c.nombre}</b>`;
    b.addEventListener('click', () => {
      state.snakeType = key; localStorage.setItem('snake3d_snake', key);
      sl.querySelectorAll('.card').forEach(x => x.classList.toggle('sel', x === b));
      preview.setType(key); renderStats(); updateLabels();
      if (state.inMenu) startMenuSnake();
    });
    sl.appendChild(b);
  }
  const fl = $('food-list'); fl.innerHTML = '';
  const foods = [...Object.entries(PREYS), [PREY_MIX, { nombre: 'Surtido', desc: 'Una presa distinta cada vez', color: 0xc9a050 }]];
  for (const [key, f] of foods) {
    const b = document.createElement('button');
    b.className = 'card' + (key === state.foodType ? ' sel' : ''); b.dataset.key = key;
    b.innerHTML = `<div class="sw" style="background:${hex(f.color)}"></div><b>${f.nombre}</b><span>${f.desc}</span>`;
    b.addEventListener('click', () => {
      state.foodType = key; localStorage.setItem('snake3d_food', key);
      fl.querySelectorAll('.card').forEach(x => x.classList.toggle('sel', x === b));
      preyPreview.set(key); updateLabels();
    });
    fl.appendChild(b);
  }
  for (const [key, m] of Object.entries(THEMES)) {
    const b = document.createElement('button');
    b.className = 'card' + (key === state.currentTheme ? ' sel' : ''); b.dataset.key = key;
    b.innerHTML = `<div class="sw" style="background:linear-gradient(90deg,${hex(m.bg)},${hex(m.suelo)},${hex(m.seto)})"></div><b>${m.nombre}</b><span>${m.desc}</span>`;
    b.addEventListener('click', () => {
      selectMap(key);
      ml.querySelectorAll('.card').forEach(x => x.classList.toggle('sel', x === b));
      updateLabels();
    });
    ml.appendChild(b);
  }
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

export function setupUI() {
  preview = createSnakePreview($('snake-preview'));
  preyPreview = createPreyPreview($('food-preview'));
  buildCards(); renderStats(); updateLabels(); setupMagnetic();

  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showScreen(b.dataset.go)));
  $('btn-play').addEventListener('click', () => { initAudio(); preview.stop(); preyPreview.stop(); createSnake(); });

  document.querySelectorAll('.diff-btn').forEach(btn => btn.addEventListener('click', () => {
    state.difficulty = btn.dataset.diff;
    state.tickMs = state.difficulty === 'Fácil' ? TICK_EASY : state.difficulty === 'Difícil' ? TICK_HARD : TICK_NORMAL;
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }));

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

  setupLobby();

  $('btn-restart').addEventListener('click', () => createSnake());
  $('btn-menu').addEventListener('click', () => showMenu());
}

// ── Lobby multijugador (usa NetworkManager) ─────────────────────
function setupLobby() {
  const status = $('mp-status'), list = $('mp-players');
  const name = () => $('mp-name').value.trim() || 'Jugador';
  const setReady = on => { $('mp-create').disabled = !on; $('mp-join').disabled = !on; };

  network.onStatus(s => { if (s === 'closed') { setReady(false); $('mp-start').classList.add('hidden'); list.innerHTML = ''; status.textContent = 'Sin conexión.'; } });
  network.onMessage(m => {
    if (m.t === 'room') {
      status.textContent = `Sala ${m.code} · ${m.players.length}/4 jugadores`;
      list.innerHTML = m.players.map(p => `<li><b>${p.name}</b>${p.id === m.host ? ' (anfitrión)' : ''}${p.id === network.id ? ' · tú' : ''}</li>`).join('');
      $('mp-start').classList.toggle('hidden', m.host !== network.id || m.started);
    } else if (m.t === 'error') status.textContent = '⚠ ' + m.msg;
    else if (m.t === 'start') status.textContent = 'Partida iniciada (el render multijugador llegará en una próxima versión).';
    else if (m.t === 'end') status.textContent = 'Partida terminada.';
  });

  $('mp-connect').addEventListener('click', async () => {
    status.textContent = 'Conectando…';
    try { await network.connect($('mp-url').value.trim()); status.textContent = 'Conectado. Crea una sala o únete con un código.'; setReady(true); }
    catch (e) { status.textContent = '⚠ ' + e.message; }
  });
  $('mp-create').addEventListener('click', () => network.createRoom(name()));
  $('mp-join').addEventListener('click', () => network.joinRoom($('mp-code').value.trim(), name()));
  $('mp-start').addEventListener('click', () => network.startGame());
}
