// Progreso del jugador: nivel de campaña (1–100), monedas, desbloqueos y tienda.
// Se guarda en localStorage (solo en este dispositivo; no es una cuenta verificada).
import { GRID } from './State.js';

export const MAX_LEVEL = 100;
const KEY = 'snake3d_profile_v1';

// ── Campaña ─────────────────────────────────────────────────────
export const STAGE_MAPS = ['bosque', 'desierto', 'sakura', 'playa', 'sabana', 'tundra', 'selva', 'pantano', 'montana', 'volcan']; // un mapa cada 10 niveles
export const stageMap = n => STAGE_MAPS[Math.min(9, Math.floor((n - 1) / 10))];

/** Dificultad del nivel n: presas para pasar, velocidad (factor sobre el tick base) y obstáculos. */
/** Tamaño del tablero en la campaña: crece con el nivel (15×15 en el nivel 1 → 60×60 en el 100; crece a la par que la serpiente). */
export const levelGrid = n => Math.round(15 + 45 * Math.sqrt((Math.min(n, MAX_LEVEL) - 1) / (MAX_LEVEL - 1)));
/** Longitud con la que empiezas el nivel: la que tenías al superar el anterior (máx. 22 % del tablero). */
export const startLength = n => Math.max(1, Math.min(profile.len || 1, Math.floor(levelGrid(n) ** 2 * 0.22)));

export function levelConfig(n) {
  const f = (n - 1) / (MAX_LEVEL - 1);                       // 0 → 1
  const cells = levelGrid(n) ** 2;
  return {
    n,
    goal: Math.min(30, 5 + Math.floor(n / 3)),
    speed: 1 - 0.5 * f,                                      // L1 = 100 %, L100 = 50 % del tick (el doble de rápido)
    obstacles: n < 3 ? 0 : Math.min(Math.floor(cells * 0.075), Math.round(cells * (0.012 + 0.058 * f))),   // más tablero → más obstáculos
    coinsPerPrey: 1 + Math.floor(n / 10),
    bonus: 10 + n,
    boss: n % 10 === 0,                                      // cada 10 niveles: nivel "jefe" (más presas, más recompensa)
  };
}
export const levelGoal = n => { const c = levelConfig(n); return c.boss ? Math.round(c.goal * 1.4) : c.goal; };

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
  maps: { bosque: [1, 0], desierto: [11, 0], sakura: [21, 0], playa: [31, 0], sabana: [41, 0], tundra: [51, 0], selva: [61, 0], pantano: [71, 0], montana: [81, 0], volcan: [91, 0] },
  grids: { 15: [1, 0], 25: [1, 0], 35: [20, 0], 45: [40, 0] },
};

// ── Perfil ──────────────────────────────────────────────────────
const blank = () => ({ level: 1, len: 1, points: 0, coins: 0, owned: { skins: [], preys: [], maps: [] }, eaten: 0, runs: 0, bestRun: 0 });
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

export function isOwned(kind, key) {
  const u = UNLOCKS[kind][key];
  if (!u) return true;
  return profile.level >= u[0] && (u[1] === 0 || profile.owned[kind]?.includes(key));
}
export const lockInfo = (kind, key) => { const [lvl, cost] = UNLOCKS[kind][key]; return { lvl, cost, levelOk: profile.level >= lvl, owned: isOwned(kind, key) }; };

/** Compra un desbloqueo. Devuelve { ok, msg }. */
export function buy(kind, key) {
  const { lvl, cost, levelOk, owned } = lockInfo(kind, key);
  if (owned) return { ok: true, msg: 'Ya lo tienes' };
  if (!levelOk) return { ok: false, msg: `Alcanza el nivel ${lvl} para desbloquearlo` };
  if (profile.coins < cost) return { ok: false, msg: `Te faltan ${cost - profile.coins} monedas` };
  profile.coins -= cost; profile.owned[kind].push(key); save();
  return { ok: true, msg: '¡Desbloqueado!' };
}

export function addCoins(n) { profile.coins += n; profile.points = (profile.points || 0) + n; }   // los puntos no se gastan en la tienda
export function addEaten() { profile.eaten++; }

/** Sube al siguiente nivel de campaña (si es el máximo alcanzado). Devuelve lo que se desbloquea con ese nivel. */
export function completeLevel(n, len = 1) {
  const unlocked = [];
  if (n >= profile.level && profile.level < MAX_LEVEL) {
    profile.level = n + 1; profile.len = Math.max(1, len);   // la serpiente conserva su tamaño en el siguiente nivel
    for (const [kind, table] of Object.entries(UNLOCKS)) {
      for (const [k, [lvl, cost]] of Object.entries(table)) if (lvl === profile.level) unlocked.push({ kind, key: k, cost });
    }
  }
  save();
  return unlocked;
}

export const nameOf = { skins: k => k, preys: k => k, maps: k => k };
