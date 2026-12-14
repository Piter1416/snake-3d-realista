// Progreso del jugador: nivel de campaña (1–100), monedas, desbloqueos y tienda.
// Se guarda en localStorage (solo en este dispositivo; no es una cuenta verificada).
import { GRID } from './State.js';

export const MAX_LEVEL = 100, WONDER_LEVELS = 40;
const KEY = 'snake3d_profile_v1';

// ── Grupos de niveles ───────────────────────────────────────────
// camino: 100 niveles (el último, en la cabeza de la cobra, es casi imposible) · maravillas: 8 maravillas × 5 niveles
export const GROUPS = {
  camino: { id: 'camino', nombre: 'El Camino de la Cobra', max: MAX_LEVEL, per: 10 },
  maravillas: { id: 'maravillas', nombre: 'Maravillas del Mundo', max: WONDER_LEVELS, per: 5 },
};
export const STAGE_MAPS = ['bosque', 'desierto', 'sakura', 'playa', 'sabana', 'tundra', 'selva', 'pantano', 'montana', 'volcan']; // un mapa cada 10 niveles
export const WONDER_MAPS = ['muralla', 'petra', 'cristo', 'machu', 'chichen', 'coliseo', 'taj', 'giza'];                           // un mapa cada 5 niveles
export const WONDER_ICONS = ['🏯', '🏛️', '⛪', '⛰️', '🛕', '🏟️', '🕌', '🔺'];
export const stageMap = (n, g = 'camino') => g === 'maravillas' ? WONDER_MAPS[Math.min(7, Math.floor((n - 1) / 5))] : STAGE_MAPS[Math.min(9, Math.floor((n - 1) / 10))];
export const isBoss = (n, g = 'camino') => n % GROUPS[g].per === 0;
export const isThrone = (n, g = 'camino') => g === 'camino' && n === MAX_LEVEL;
export const lvlOf = (g = 'camino') => g === 'maravillas' ? profile.wlevel : profile.level;
export const lenOf = (g = 'camino') => g === 'maravillas' ? profile.wlen : profile.len;

// Las maravillas recorren una dificultad equivalente a los niveles 20 → 80 del camino
const diff = (n, g) => g === 'maravillas' ? 20 + (n - 1) * 60 / (WONDER_LEVELS - 1) : n;

/** Tamaño del tablero: crece con el nivel (15×15 en el nivel 1 → 60×60 en el 100; crece a la par que la serpiente). */
export const levelGrid = (n, g = 'camino') => Math.round(15 + 45 * Math.sqrt((Math.min(diff(n, g), MAX_LEVEL) - 1) / (MAX_LEVEL - 1)));
/**
 * Longitud con la que empiezas el nivel n: la que tendrías si hubieras superado todos los anteriores (una casilla por presa,
 * con tope del 22 % del tablero de cada nivel). Depende solo del nivel: rejugar el 6 siempre empieza igual, vayas por donde vayas.
 */
export function startLength(n, g = 'camino') {
  let len = 1;
  for (let k = 1; k < n; k++) len = Math.min(len + levelGoal(k, g), Math.floor(levelGrid(k + 1, g) ** 2 * 0.22));
  return Math.max(1, len);
}

/** Dificultad del nivel n: presas para pasar, velocidad (factor sobre el tick base) y obstáculos. */
export function levelConfig(n, g = 'camino') {
  const d = diff(n, g), f = (d - 1) / (MAX_LEVEL - 1);       // 0 → 1
  const cells = levelGrid(n, g) ** 2;
  if (isThrone(n, g)) {
    // El Trono de la Cobra Rey: velocidad extrema, 80 presas y un tablero lleno de obstáculos. Está pensado para que nadie lo pase.
    return { n, goal: 80, speed: 0.3, obstacles: Math.floor(cells * 0.12), coinsPerPrey: 20, bonus: 5000, boss: true, throne: true };
  }
  return {
    n,
    goal: Math.min(30, 5 + Math.floor(d / 3)),
    speed: 1 - 0.5 * f,                                      // inicio = 100 %, nivel 100 = 50 % del tick (el doble de rápido)
    obstacles: d < 3 ? 0 : Math.min(Math.floor(cells * 0.075), Math.round(cells * (0.012 + 0.058 * f))),   // más tablero → más obstáculos
    coinsPerPrey: 1 + Math.floor(d / 10),
    bonus: Math.round(10 + d),
    boss: isBoss(n, g),                                      // jefe al final de cada tramo (más presas, más recompensa)
  };
}
export const levelGoal = (n, g = 'camino') => { const c = levelConfig(n, g); return c.boss && !c.throne ? Math.round(c.goal * 1.4) : c.goal; };

const TITLES = ['Huevo', 'Cría', 'Novato', 'Aprendiz', 'Cazador', 'Acechador', 'Venenoso', 'Depredador', 'Rey de la jungla', 'Leyenda', 'Ouroboros'];
export const titleFor = n => TITLES[Math.min(10, Math.floor(n / 10))];

// ── Catálogo de desbloqueos: nivel mínimo y precio en monedas (0 = gratis al llegar al nivel) ──
export const UNLOCKS = {
  skins: {
    piton: [1, 0], cascabel: [1, 0], coral: [3, 80], liga: [6, 140], vibora: [10, 220], anaconda: [15, 340],
    mamba: [22, 500], reticulada: [30, 720], cobra: [40, 1000], magica: [55, 1600],
  },
  preys: {
    manzana: [1, 0], raton: [2, 30], pollo: [4, 60], rana: [7, 90], conejo: [10, 140], huevo: [14, 200],
    pez: [20, 280], pajaro: [28, 400], lagartija: [38, 560], grillo: [50, 800], mix: [12, 100],
  },
  maps: {
    bosque: [1, 0], desierto: [11, 0], sakura: [21, 0], playa: [31, 0], sabana: [41, 0], tundra: [51, 0], selva: [61, 0], pantano: [71, 0], montana: [81, 0], volcan: [91, 0],
    // Maravillas del Mundo ('w' = se miden con el nivel de ese grupo): se desbloquean al superar la maravilla anterior
    muralla: [1, 0, 'w'], petra: [6, 0, 'w'], cristo: [11, 0, 'w'], machu: [16, 0, 'w'], chichen: [21, 0, 'w'], coliseo: [26, 0, 'w'], taj: [31, 0, 'w'], giza: [36, 0, 'w'],
  },
  grids: { 15: [1, 0], 25: [1, 0], 35: [20, 0], 45: [40, 0] },
};

// ── Perfil ──────────────────────────────────────────────────────
const blank = () => ({ level: 1, len: 1, wlevel: 1, wlen: 1, champion: false, points: 0, coins: 0, owned: { skins: [], preys: [], maps: [] }, eaten: 0, runs: 0, bestRun: 0 });
// Reinicio único de datos de prueba: perfiles, nombres y ranking local de quienes probaron el juego empiezan de cero
const RESET_ID = '2026-12-14-inicio-limpio';
try {
  if (localStorage.getItem('snake3d_reset') !== RESET_ID) {
    for (const k of [KEY, 'snake3d_players_v1', 'snake3d_name']) localStorage.removeItem(k);
    localStorage.setItem('snake3d_reset', RESET_ID);
  }
} catch { /* sin localStorage */ }

export const profile = (() => {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return blank(); }
})();
const listeners = new Set();
export const onProfile = fn => listeners.add(fn);
// ── Jugadores: cada nombre tiene su propio perfil (nivel, monedas, desbloqueos, puntos) en este dispositivo ──
const PKEY = 'snake3d_players_v1';
let players = null;
try { players = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch { players = null; }
let current = (localStorage.getItem('snake3d_name') || '').trim();
const snapshot = () => JSON.parse(JSON.stringify(profile));
const keyOf = n => n.trim().toLowerCase();
const replaceProfile = data => { for (const k of Object.keys(profile)) delete profile[k]; Object.assign(profile, blank(), data); };

export function save() {
  localStorage.setItem(KEY, JSON.stringify(profile));
  if (current) { players = players || {}; players[keyOf(current)] = { name: current, data: snapshot() }; localStorage.setItem(PKEY, JSON.stringify(players)); }
  listeners.forEach(f => f(profile));
}
export const currentPlayer = () => current;

/** Cambia de jugador por nombre: guarda el perfil actual y carga el del nuevo (o uno en blanco). */
export function switchPlayer(name) {
  name = name.trim();
  if (!name || keyOf(name) === keyOf(current)) { if (name && name !== current) { current = name; save(); } return; }
  const first = !players;                       // primera vez: el progreso que ya había pasa a ser de este jugador
  if (current) save();
  players = players || {};
  current = name; localStorage.setItem('snake3d_name', name);
  const known = players[keyOf(name)];
  if (!first) replaceProfile(known ? known.data : blank());
  save();
}

/** Ranking local: todos los jugadores de este dispositivo ordenados por puntos. */
export function allPlayers() {
  const list = Object.values(players || {}).map(p => ({ name: p.name, level: p.data.level, points: p.data.points || 0, eaten: p.data.eaten || 0 }));
  return list.sort((a, b) => b.points - a.points || b.level - a.level);
}

// Recompensa por nivel: al llegar al nivel indicado se desbloquea gratis. Con monedas se puede comprar antes de llegar.
const lvlFor = u => u[2] === 'w' ? profile.wlevel : profile.level;
export function isOwned(kind, key) {
  const u = UNLOCKS[kind][key];
  if (!u) return true;
  return lvlFor(u) >= u[0] || !!profile.owned[kind]?.includes(key);
}
export const lockInfo = (kind, key) => { const u = UNLOCKS[kind][key], [lvl, cost] = u; return { lvl, cost, group: u[2] === 'w' ? 'maravillas' : 'camino', levelOk: lvlFor(u) >= lvl, owned: isOwned(kind, key) }; };

/** Compra anticipada de un desbloqueo (solo si tiene precio). Devuelve { ok, msg }. */
export function buy(kind, key) {
  const { lvl, cost, owned, group } = lockInfo(kind, key);
  if (owned) return { ok: true, msg: 'Ya lo tienes' };
  if (!cost) return { ok: false, msg: `Se desbloquea al llegar al nivel ${lvl}${group === 'maravillas' ? ' de las Maravillas' : ''}` };
  if (profile.coins < cost) return { ok: false, msg: `Te faltan ${cost - profile.coins} monedas` };
  profile.coins -= cost; profile.owned[kind].push(key); save();
  return { ok: true, msg: '¡Desbloqueado!' };
}

/** Recompensas que se desbloquean al llegar al nivel n de un grupo. */
export function rewardsAt(n, g = 'camino') {
  const out = [];
  for (const [kind, table] of Object.entries(UNLOCKS)) for (const [key, u] of Object.entries(table)) {
    if (u[0] === n && n > 1 && (u[2] === 'w') === (g === 'maravillas')) out.push({ kind, key, cost: u[1] });
  }
  return out;
}

export function addCoins(n) { profile.coins += n; profile.points = (profile.points || 0) + n; }   // los puntos no se gastan en la tienda
export function addEaten() { profile.eaten++; }

/** Sube al siguiente nivel del grupo (si es el máximo alcanzado). Devuelve lo que se desbloquea al llegar a él. */
export function completeLevel(n, len = 1, g = 'camino') {
  const unlocked = [], max = GROUPS[g].max, key = g === 'maravillas' ? 'wlevel' : 'level', lk = g === 'maravillas' ? 'wlen' : 'len';
  if (isThrone(n, g)) profile.champion = true;
  const cap = g === 'maravillas' ? max + 1 : max;            // en Maravillas 41 = completadas
  if (n >= profile[key] && profile[key] < cap) {
    profile[key] = n + 1; profile[lk] = Math.max(1, len);    // la serpiente conserva su tamaño en el siguiente nivel
    unlocked.push(...rewardsAt(profile[key], g));
  }
  save();
  return unlocked;
}

export const nameOf = { skins: k => k, preys: k => k, maps: k => k };
