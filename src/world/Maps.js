// Mapas: cada uno define cielo, niebla, luz, materiales, vegetación y partículas.
import * as THREE from 'three';
import { state } from '../core/State.js';
import { ctx } from './Scene.js';
import { setEnvIntensity, LIGHT } from './Materials.js';
import { buildMapDecor } from './Decor.js';
import { applyTimeOfDay } from './DayNightCycle.js';
import { buildSurround } from './Surround.js';
import { buildBorder } from './Border.js';
import { applySurfaceTextures } from './Scene.js';

export const THEMES = {
  bosque: {
    nombre: 'Bosque ancestral', desc: 'Niebla suave, pinos y robles, ciervos, conejos y pájaros.',
    bg: 0x8fb8a0, fog: 0x86b09a, fogD: 0.032, suelo: 0x5f9d52, muro: 0x5a5a48, seto: 0x2f6b3a,
    cielo: 0xcfe8d0, terreno: 0x35552f, hemis: 0.8, sol: 0xfff1c4, solI: 1.5, sunDir: [12, 22, 8],
    estrellas: false, particulas: 0xd8ff7a, exposure: 1.05, env: 0.6, startTime: 0.38,
    sky: { day: [0x4a86c8, 0xb5dcc6], dusk: [0x3a4a7a, 0xf0a070], night: [0x050b1a, 0x14243a] },
    decor: [
      { kind: 'tronco', count: 6, d: [0.8, 6], s: [0.9, 1.5] },
      { kind: 'tocon', count: 6, d: [0.6, 6], s: [0.8, 1.3] },
      { kind: 'piedras', count: 6, d: [0.6, 6], s: [0.8, 1.3] },
      { kind: 'pino', count: 24, d: [1.4, 9], s: [0.9, 1.7] },
      { kind: 'roble', count: 12, d: [1.6, 9], s: [0.9, 1.5] },
      { kind: 'arbusto', count: 14, d: [0.5, 5], s: [0.7, 1.2] },
      { kind: 'helecho', count: 26, d: [0.4, 8], s: [0.9, 1.6] },
      { kind: 'seta', count: 12, d: [0.4, 7], s: [0.8, 1.4] },
      { kind: 'flor', count: 22, d: [0.3, 7], s: [0.8, 1.3] },
      { kind: 'roca', count: 7, d: [0.8, 6], s: [0.6, 1.1] },
    ],
    rays: true,
    ambient: { shape: 'sphere', glow: true, count: 36, colors: [0xd8ff7a, 0xfff2a0], size: 0.05, y: [0.4, 3.2], vy: [-0.08, 0.08], sway: 0.35, area: 26, opacity: 0.95 },
    fauna: [{ sp: 'ciervo', n: 2 }, { sp: 'conejo', n: 4 }, { sp: 'gorrion', n: 7 }, { sp: 'mariposa', n: 9 }],
  },
  desierto: {
    nombre: 'Desierto al atardecer', desc: 'Sol bajo, dunas y cactus; coyotes, lagartos, águilas y buitres.',
    bg: 0xeaa36a, fog: 0xe69a62, fogD: 0.02, suelo: 0xd9a05b, muro: 0x9c6b3a, seto: 0xb5793c,
    cielo: 0xffc48a, terreno: 0xb5703a, hemis: 0.65, sol: 0xff9a4d, solI: 2.0, sunDir: [32, 8, 14],
    estrellas: false, particulas: 0xf4d03f, exposure: 1.1, env: 0.5, startTime: 0.73,
    sky: { day: [0x6fa0d6, 0xf2cfa0], dusk: [0x6a4a7a, 0xff8f50], night: [0x0a0f25, 0x2a2540] },
    decor: [
      { kind: 'piedras', count: 7, d: [0.6, 8], s: [0.8, 1.4], c: 0xa08060 },
      { kind: 'dune', count: 11, d: [8, 24] },
      { kind: 'cactus', count: 15, d: [1.5, 8], s: [0.9, 1.6] },
      { kind: 'arbolMuerto', count: 5, d: [3, 9], s: [0.9, 1.4], c: 0x6a5238 },
      { kind: 'hierbaAlta', count: 20, d: [0.6, 8], s: [0.7, 1.1], c: 0xb8a060 },
      { kind: 'roca', count: 12, d: [1, 9], s: [0.7, 1.4], c: 0x9a7a5a },
    ],
    ambient: { shape: 'sphere', count: 80, colors: [0xf4d9a0, 0xffe6b0], size: 0.035, y: [0.2, 3.5], vy: [0.0, 0.05], sway: 0.25, wind: 1.1, area: 30, opacity: 0.55 },
    fauna: [{ sp: 'coyote', n: 2 }, { sp: 'lagarto', n: 5 }, { sp: 'aguila', n: 2 }, { sp: 'buitre', n: 2 }, { sp: 'murcielago', n: 5 }],
  },
  sakura: {
    nombre: 'Templo de sakura', desc: 'Pétalos, linternas de piedra, bambú, grullas y mariposas.',
    bg: 0xf6c9d6, fog: 0xf3cfdb, fogD: 0.016, suelo: 0xd8c9bd, muro: 0x7a5a4a, seto: 0xf4a6bf,
    cielo: 0xffd9e6, terreno: 0xe3b8c4, hemis: 0.85, sol: 0xfff0e0, solI: 1.3, sunDir: [10, 18, 16],
    estrellas: false, particulas: 0xffb6c8, exposure: 1.05, env: 0.65, pond: 0x2a5f7a, startTime: 0.33,
    sky: { day: [0x8db8ee, 0xffe0ea], dusk: [0x6a5a9a, 0xffa0a0], night: [0x0c1030, 0x2a2048] },
    decor: [
      { kind: 'piedras', count: 6, d: [0.6, 6], s: [0.8, 1.3], c: 0x9a9690 },
      { kind: 'tocon', count: 4, d: [0.6, 6], s: [0.8, 1.2], c: 0x6a4a3a },
      { kind: 'sakura', count: 18, d: [1.5, 9], s: [0.9, 1.5] },
      { kind: 'bambu', count: 9, d: [2, 9], s: [0.9, 1.4] },
      { kind: 'lantern' },
      { kind: 'hierba', count: 24, d: [0.4, 8], s: [0.8, 1.3], c: 0x7ab060 },
      { kind: 'flor', count: 14, d: [0.4, 7], s: [0.8, 1.2], c: 0xffc8dc },
      { kind: 'roca', count: 8, d: [1, 7], s: [0.6, 1.0] },
    ],
    ambient: { shape: 'plane', count: 70, colors: [0xffb6c8, 0xffd0e0, 0xffffff], size: 0.14, y: [0.2, 9], vy: [0.25, 0.6], sway: 0.6, area: 26, opacity: 0.85 },
    fauna: [{ sp: 'grulla', n: 2 }, { sp: 'gorrion', n: 6 }, { sp: 'mariposa', n: 8 }, { sp: 'conejo', n: 2 }],
  },
  tundra: {
    nombre: 'Tundra nocturna', desc: 'Aurora boreal, nieve fina, renos, zorros polares y búhos.',
    bg: 0x0b1530, fog: 0x101d40, fogD: 0.02, suelo: 0xdfe9f2, muro: 0x8fa9c4, seto: 0x9fc3d8,
    cielo: 0x1b2a55, terreno: 0x9db4cc, hemis: 0.4, sol: 0x8fb2ff, solI: 1.1, sunDir: [-14, 20, -9],
    estrellas: true, particulas: 0xe0f8f8, exposure: 1.0, env: 0.3, aurora: true, startTime: 0.0, dayAmount: 0.3, moonI: 1.1,
    sky: { day: [0x24407a, 0x6a86b8], dusk: [0x2a2f66, 0xc07a8a], night: [0x04081c, 0x0e1a3c] },
    decor: [
      { kind: 'piedras', count: 10, d: [0.6, 8], s: [0.8, 1.5], c: 0x8a9096 },
      { kind: 'pinoNieve', count: 26, d: [1.4, 9], s: [0.9, 1.7] },
      { kind: 'montana', count: 4, d: [11, 20], s: [6, 10], c: 0x7a8ca4 },
      { kind: 'roca', count: 12, d: [0.8, 8], s: [0.6, 1.2], c: 0x8a96a6 },
    ],
    ambient: { shape: 'sphere', count: 110, colors: [0xffffff, 0xdcefff], size: 0.045, y: [0, 11], vy: [0.5, 1.0], sway: 0.4, wind: 0.3, area: 26, opacity: 0.85 },
    fauna: [{ sp: 'reno', n: 2 }, { sp: 'zorro', n: 3 }, { sp: 'buho', n: 3 }],
  },
  sabana: {
    nombre: 'Sabana africana', desc: 'Acacias y hierba alta al atardecer, con cebras, jirafas y buitres.',
    bg: 0xf0cf8a, fog: 0xe8c27a, fogD: 0.014, suelo: 0xc9a85a, muro: 0x8a6a3a, seto: 0x9a8a3a,
    cielo: 0xffe0a0, terreno: 0xa88a45, hemis: 0.75, sol: 0xffd890, solI: 2.0, sunDir: [26, 14, 10],
    estrellas: false, particulas: 0xf0d080, exposure: 1.1, env: 0.55, startTime: 0.7,
    sky: { day: [0x5a9ae0, 0xf6e0b0], dusk: [0x5a4a7a, 0xff9a50], night: [0x080c20, 0x2a2438] },
    decor: [
      { kind: 'piedras', count: 8, d: [0.6, 8], s: [0.8, 1.4], c: 0x9a8868 },
      { kind: 'tocon', count: 4, d: [0.6, 7], s: [0.8, 1.3], c: 0x7a6040 },
      { kind: 'acacia', count: 12, d: [2, 10], s: [1.1, 1.9] },
      { kind: 'hierbaAlta', count: 56, d: [0.5, 9], s: [0.8, 1.4] },
      { kind: 'arbusto', count: 8, d: [1, 8], s: [0.7, 1.1], c: 0x8a8a3a },
      { kind: 'roca', count: 8, d: [1, 9], s: [0.7, 1.3], c: 0xa08a68 },
    ],
    ambient: { shape: 'sphere', count: 60, colors: [0xf4d9a0, 0xffe6b0], size: 0.035, y: [0.2, 3.5], vy: [0.0, 0.05], sway: 0.25, wind: 0.8, area: 30, opacity: 0.5 },
    fauna: [{ sp: 'cebra', n: 3 }, { sp: 'jirafa', n: 2 }, { sp: 'buitre', n: 3 }, { sp: 'murcielago', n: 4 }],
  },
  selva: {
    nombre: 'Selva tropical', desc: 'Palmeras, helechos y flores; loros, ranas y mariposas.',
    bg: 0x5fa874, fog: 0x4f9a68, fogD: 0.035, suelo: 0x3f8a45, muro: 0x4a4a32, seto: 0x1f6a30,
    cielo: 0xbfe8c8, terreno: 0x244a28, hemis: 0.8, sol: 0xfff0b0, solI: 1.4, sunDir: [10, 24, 6],
    estrellas: false, particulas: 0xb0ff7a, exposure: 1.0, env: 0.6, startTime: 0.42,
    sky: { day: [0x3a8ac0, 0xa8dcb8], dusk: [0x3a4a6a, 0xe8905a], night: [0x040c14, 0x10261e] },
    decor: [
      { kind: 'tronco', count: 6, d: [0.8, 6], s: [1, 1.6], c: 0x5a4030 },
      { kind: 'piedras', count: 5, d: [0.6, 6], s: [0.8, 1.3], c: 0x6a7060 },
      { kind: 'palmera', count: 14, d: [1.5, 10], s: [1.0, 1.6] },
      { kind: 'helecho', count: 40, d: [0.5, 9], s: [1.0, 1.8] },
      { kind: 'bambu', count: 8, d: [2, 9], s: [1.0, 1.5] },
      { kind: 'flor', count: 16, d: [0.4, 8], s: [0.9, 1.4], c: 0xff6a8a },
      { kind: 'flor', count: 12, d: [0.4, 8], s: [0.9, 1.4], c: 0xf5e56a },
      { kind: 'arbusto', count: 14, d: [0.5, 6], s: [0.8, 1.3], c: 0x1f7a38 },
      { kind: 'seta', count: 8, d: [0.4, 7], s: [0.8, 1.3] },
    ],
    rays: true,
    ambient: { shape: 'sphere', glow: true, count: 40, colors: [0xb0ff7a, 0xe8ffa0], size: 0.05, y: [0.4, 3.4], vy: [-0.08, 0.08], sway: 0.35, area: 26, opacity: 0.9 },
    fauna: [{ sp: 'loro', n: 6 }, { sp: 'rana', n: 5 }, { sp: 'mariposa', n: 12 }, { sp: 'murcielago', n: 4 }],
  },
  playa: {
    nombre: 'Playa tropical', desc: 'Arena clara, palmeras, mar abierto, gaviotas y cangrejos.',
    bg: 0xa8dcf0, fog: 0xbfe4f2, fogD: 0.012, suelo: 0xf0dcae, muro: 0xb89a6a, seto: 0x4f9a5a,
    cielo: 0xd4f0ff, terreno: 0xe6d29a, hemis: 0.9, sol: 0xfff4d8, solI: 2.2, sunDir: [16, 26, -6],
    estrellas: false, particulas: 0xfff4d8, exposure: 1.1, env: 0.75, sea: 0x2a8fb0, startTime: 0.45,
    sky: { day: [0x3a96e8, 0xbfe8ff], dusk: [0x5a5a9a, 0xffa070], night: [0x050c20, 0x142a44] },
    decor: [
      { kind: 'piedras', count: 7, d: [0.6, 7], s: [0.8, 1.4], c: 0xaaa090 },
      { kind: 'tronco', count: 3, d: [0.6, 6], s: [1, 1.6], c: 0x8a7a64 },
      { kind: 'palmera', count: 12, d: [1.5, 6], s: [1.0, 1.6], c: 0x3f9a3a },
      { kind: 'hierba', count: 20, d: [0.4, 6], s: [0.8, 1.2], c: 0x9ab04a },
      { kind: 'roca', count: 8, d: [1, 6], s: [0.6, 1.1], c: 0xa8a298 },
    ],
    ambient: { shape: 'sphere', count: 30, colors: [0xfff4d8], size: 0.03, y: [0.2, 3], vy: [0.0, 0.04], sway: 0.2, wind: 0.8, area: 30, opacity: 0.35 },
    fauna: [{ sp: 'gaviota', n: 6 }, { sp: 'cangrejo', n: 6, d: [1.6, 6.2] }, { sp: 'murcielago', n: 3 }],
  },
  volcan: {
    nombre: 'Tierras volcánicas', desc: 'Conos con cráter incandescente, brasas, lagartos y buitres.',
    bg: 0x3a2220, fog: 0x4a2a24, fogD: 0.015, suelo: 0x4a4040, muro: 0x2a2422, seto: 0x3a2a26,
    cielo: 0x8a4a3a, terreno: 0x2a2220, hemis: 0.5, sol: 0xff8a4a, solI: 1.5, sunDir: [-20, 10, 10],
    estrellas: false, particulas: 0xff8a30, exposure: 1.05, env: 0.4, startTime: 0.72,
    sky: { day: [0x6a4a5a, 0xd88a5a], dusk: [0x4a2a3a, 0xff6a2a], night: [0x0c0608, 0x3a1410] },
    decor: [
      { kind: 'piedras', count: 10, d: [0.6, 8], s: [0.9, 1.6], c: 0x3a3436 },
      { kind: 'volcan', count: 3, d: [10, 17], s: [5, 7] },
      { kind: 'volcanica', count: 18, d: [1, 9], s: [0.9, 1.6] },
      { kind: 'roca', count: 10, d: [1, 9], s: [0.7, 1.3], c: 0x3a3434 },
      { kind: 'arbolMuerto', count: 8, d: [2, 9], s: [0.9, 1.4], c: 0x2a2220 },
    ],
    ambient: { shape: 'sphere', glow: true, count: 70, colors: [0xff7a20, 0xffb040], size: 0.04, y: [0, 10], vy: [-0.7, -0.25], sway: 0.35, wind: 0.4, area: 26, opacity: 1 },
    fauna: [{ sp: 'lagarto', n: 5 }, { sp: 'buitre', n: 3 }, { sp: 'murcielago', n: 8 }],
  },
  montana: {
    nombre: 'Montañas alpinas', desc: 'Picos nevados, pinos y prados; cabras montesas y águilas.',
    bg: 0x9ac0e0, fog: 0xb0d0e8, fogD: 0.018, suelo: 0x7a9a5a, muro: 0x6a6a68, seto: 0x4a7a4a,
    cielo: 0xd8ecfa, terreno: 0x5a7a4a, hemis: 0.85, sol: 0xfff6e0, solI: 1.9, sunDir: [14, 26, -10],
    estrellas: false, particulas: 0xffffff, exposure: 1.05, env: 0.7, startTime: 0.4,
    sky: { day: [0x2a7ad8, 0xc4e4ff], dusk: [0x4a4a8a, 0xff9a7a], night: [0x040a1c, 0x101c34] },
    decor: [
      { kind: 'piedras', count: 12, d: [0.6, 9], s: [0.9, 1.6], c: 0x7a7a7e },
      { kind: 'montana', count: 6, d: [11, 20], s: [6, 10], c: 0x6a7a8a },
      { kind: 'pino', count: 20, d: [1.5, 9], s: [0.9, 1.6] },
      { kind: 'roca', count: 14, d: [0.8, 8], s: [0.7, 1.4], c: 0x8a8a8a },
      { kind: 'hierba', count: 34, d: [0.4, 8], s: [0.9, 1.4], c: 0x7ab050 },
      { kind: 'flor', count: 20, d: [0.4, 8], s: [0.8, 1.2], c: 0xffffff },
    ],
    ambient: { shape: 'sphere', count: 30, colors: [0xffffff], size: 0.03, y: [0.5, 7], vy: [-0.1, 0.1], sway: 0.4, wind: 0.5, area: 28, opacity: 0.5 },
    fauna: [{ sp: 'cabra', n: 4 }, { sp: 'aguila', n: 3 }, { sp: 'conejo', n: 3 }, { sp: 'buho', n: 2 }],
  },
  pantano: {
    nombre: 'Pantano brumoso', desc: 'Juncos, árboles muertos y niebla; ranas, garzas, libélulas.',
    bg: 0x7a9a7a, fog: 0x6a8a70, fogD: 0.04, suelo: 0x5a7a45, muro: 0x3a4a3a, seto: 0x3a6a3a,
    cielo: 0xa8c8a8, terreno: 0x2a4030, hemis: 0.7, sol: 0xe8f0b0, solI: 1.0, sunDir: [8, 18, 14],
    estrellas: false, particulas: 0xd8ff7a, exposure: 1.0, env: 0.5, pond: 0x2f4f3a, startTime: 0.3,
    sky: { day: [0x5a8aaa, 0xa8c8b0], dusk: [0x3a4a5a, 0xd8905a], night: [0x04080c, 0x0e1c18] },
    decor: [
      { kind: 'tronco', count: 7, d: [0.6, 6], s: [1, 1.6], c: 0x4a3a2a },
      { kind: 'tocon', count: 6, d: [0.6, 6], s: [0.8, 1.3], c: 0x4a3a2a },
      { kind: 'junco', count: 36, d: [0.5, 8], s: [0.9, 1.5] },
      { kind: 'arbolMuerto', count: 10, d: [1.8, 9], s: [0.9, 1.5], c: 0x4a3a2c },
      { kind: 'roble', count: 6, d: [2, 9], s: [0.9, 1.4], c: 0x4a6a30 },
      { kind: 'helecho', count: 20, d: [0.4, 8], s: [0.9, 1.5], c: 0x4a7a3a },
      { kind: 'arbusto', count: 12, d: [0.5, 6], s: [0.7, 1.2], c: 0x3a5a2a },
      { kind: 'seta', count: 10, d: [0.4, 7], s: [0.8, 1.3] },
    ],
    rays: true,
    ambient: { shape: 'sphere', glow: true, count: 50, colors: [0xd8ff7a, 0xfff2a0], size: 0.05, y: [0.3, 3], vy: [-0.08, 0.08], sway: 0.35, area: 26, opacity: 0.95 },
    fauna: [{ sp: 'rana', n: 7 }, { sp: 'garza', n: 2 }, { sp: 'libelula', n: 10 }, { sp: 'murcielago', n: 5 }],
  },
};

// ── Maravillas del Mundo: cada mapa tiene un monumento procedural al fondo del tablero ──
const maravilla = (base, o) => ({ ...THEMES[base], ...o });
THEMES.muralla = maravilla('montana', {
  nombre: 'Gran Muralla China', fauna: [{ sp: 'panda', n: 1 }, { sp: 'grulla', n: 1 }, { sp: 'aguila', n: 2 }, { sp: 'gorrion', n: 6 }, { sp: 'mariposa', n: 6 }], desc: 'La muralla serpentea sobre montañas entre la bruma.',
  bg: 0xa8bccc, fog: 0xa4b8c8, fogD: 0.02, suelo: 0x7f9a58, muro: 0x9a8a70, seto: 0x5a7a4a, cielo: 0xc8d8e4, terreno: 0x4a6a3a,
  decor: [{ kind: 'montana', count: 6, d: [14, 26], s: [5, 9], c: 0x6a7a8a }, { kind: 'pino', count: 16, d: [1.4, 9], s: [0.9, 1.6] },
    { kind: 'roca', count: 8, d: [0.8, 8], s: [0.7, 1.3], c: 0x8a8a8a }, { kind: 'arbusto', count: 10, d: [0.5, 7], s: [0.7, 1.2] }, { kind: 'hierba', count: 26, d: [0.4, 8], s: [0.9, 1.4], c: 0x7ab050 }],
});
THEMES.petra = maravilla('desierto', {
  nombre: 'Petra', fauna: [{ sp: 'camello', n: 2 }, { sp: 'lagarto', n: 4 }, { sp: 'aguila', n: 2 }, { sp: 'buitre', n: 2 }, { sp: 'murcielago', n: 4 }], desc: 'Fachada tallada en roca rosada entre cañones y dunas.',
  bg: 0xe9a77a, fog: 0xe39a6e, fogD: 0.02, suelo: 0xc88a5e, muro: 0xa0623a, seto: 0xb5793c, cielo: 0xffbf8a, terreno: 0xa8582c,
  decor: [{ kind: 'piedras', count: 9, d: [0.6, 8], s: [0.8, 1.4], c: 0xb87850 }, { kind: 'dune', count: 9, d: [10, 24] },
    { kind: 'arbolMuerto', count: 5, d: [2, 9], s: [0.9, 1.3], c: 0x6a5238 }, { kind: 'hierbaAlta', count: 10, d: [0.6, 8], s: [0.7, 1.1], c: 0xb8a060 }, { kind: 'roca', count: 7, d: [0.8, 8], s: [0.7, 1.3], c: 0xa86a44 }],
});
THEMES.cristo = maravilla('selva', {
  nombre: 'Cristo Redentor', fauna: [{ sp: 'capibara', n: 2 }, { sp: 'loro', n: 8 }, { sp: 'mariposa', n: 12 }, { sp: 'gaviota', n: 3 }], desc: 'La estatua sobre el cerro, entre selva y cielo de Río.',
  bg: 0x8fc8e8, fog: 0xa8d4ea, fogD: 0.016, suelo: 0x4a9a50, muro: 0x7a7a70, seto: 0x2f7a3e, cielo: 0xc4e4f4, terreno: 0x2f6a3a,
  sky: { day: [0x3a86d8, 0xbfe4f4], dusk: [0x4a4a8a, 0xf0a070], night: [0x050b1a, 0x14243a] },
  decor: [{ kind: 'palmera', count: 10, d: [2, 10], s: [0.9, 1.4] }, { kind: 'arbusto', count: 14, d: [0.5, 7], s: [0.7, 1.2] },
    { kind: 'helecho', count: 14, d: [0.4, 8], s: [0.9, 1.6] }, { kind: 'flor', count: 14, d: [0.4, 8], s: [0.8, 1.3] }, { kind: 'roca', count: 6, d: [0.8, 8], s: [0.7, 1.2] }],
});
THEMES.machu = maravilla('montana', {
  nombre: 'Machu Picchu', fauna: [{ sp: 'llama', n: 3 }, { sp: 'buitre', n: 3 }, { sp: 'mariposa', n: 6 }, { sp: 'loro', n: 3 }], desc: 'Terrazas de piedra entre nubes y picos andinos.',
  bg: 0xb8d0d8, fog: 0xc4d8dc, fogD: 0.03, suelo: 0x72a05a, muro: 0x8a8a78, seto: 0x5a8a4a, cielo: 0xd4e4e8, terreno: 0x4a6a40,
  decor: [{ kind: 'montana', count: 6, d: [14, 28], s: [5, 9], c: 0x5f7a62 }, { kind: 'hierba', count: 34, d: [0.4, 8], s: [0.9, 1.4], c: 0x7ab050 },
    { kind: 'arbusto', count: 10, d: [0.5, 7], s: [0.7, 1.2] }, { kind: 'roca', count: 8, d: [0.8, 8], s: [0.7, 1.3], c: 0x8a8a80 }, { kind: 'flor', count: 10, d: [0.4, 8], s: [0.8, 1.2] }],
});
THEMES.chichen = maravilla('selva', {
  nombre: 'Chichén Itzá', fauna: [{ sp: 'jaguar', n: 1 }, { sp: 'iguana', n: 3 }, { sp: 'loro', n: 6 }, { sp: 'mariposa', n: 10 }, { sp: 'murcielago', n: 4 }], desc: 'La pirámide de Kukulkán en plena selva maya.',
  bg: 0x7ab87a, fog: 0x6aa870, fogD: 0.028, suelo: 0x5a8a42, muro: 0x8a8470, seto: 0x2f6a30, terreno: 0x2f5a30,
  decor: [{ kind: 'palmera', count: 12, d: [2, 10], s: [0.9, 1.4] }, { kind: 'arbusto', count: 14, d: [0.5, 7], s: [0.7, 1.2] },
    { kind: 'helecho', count: 16, d: [0.4, 8], s: [0.9, 1.6] }, { kind: 'roble', count: 6, d: [2, 10], s: [0.9, 1.4] }, { kind: 'piedras', count: 6, d: [0.6, 7], s: [0.8, 1.3], c: 0x9a9480 }],
});
THEMES.coliseo = maravilla('sabana', {
  nombre: 'Coliseo de Roma', fauna: [{ sp: 'lobo', n: 1 }, { sp: 'gorrion', n: 8 }, { sp: 'gaviota', n: 3 }], desc: 'Ruinas romanas, cipreses y luz dorada.',
  bg: 0xf0c890, fog: 0xe8c088, fogD: 0.012, suelo: 0xd3b97c, muro: 0x9a8a6a, seto: 0x4a6a3a, cielo: 0xffd9a0, terreno: 0x7a7a42,
  decor: [{ kind: 'pino', count: 10, d: [1.5, 10], s: [0.9, 1.5] }, { kind: 'piedras', count: 8, d: [0.6, 8], s: [0.8, 1.4], c: 0xc8b890 },
    { kind: 'arbusto', count: 10, d: [0.5, 7], s: [0.7, 1.2] }, { kind: 'hierbaAlta', count: 22, d: [0.5, 9], s: [0.8, 1.3], c: 0xb8a060 }, { kind: 'roble', count: 4, d: [2, 10], s: [0.9, 1.4] }],
});
THEMES.taj = maravilla('sakura', {
  nombre: 'Taj Mahal', fauna: [{ sp: 'elefante', n: 1 }, { sp: 'gorrion', n: 6 }, { sp: 'mariposa', n: 8 }, { sp: 'loro', n: 3 }], desc: 'Mármol blanco, jardines y estanque al amanecer.',
  bg: 0xf6d8d0, fog: 0xf2dcd4, fogD: 0.014, suelo: 0x7aa860, muro: 0xe8e0d0, seto: 0x4a8a50, cielo: 0xffe4d8, terreno: 0xcdbfa0, pond: null, startTime: 0.3,
  decor: [{ kind: 'arbusto', count: 14, d: [0.5, 7], s: [0.7, 1.2] }, { kind: 'flor', count: 22, d: [0.4, 8], s: [0.8, 1.3] },
    { kind: 'palmera', count: 6, d: [2, 10], s: [0.9, 1.3] }, { kind: 'piedras', count: 4, d: [0.6, 7], s: [0.8, 1.2], c: 0xd8d0c0 }],
  ambient: { shape: 'plane', count: 50, colors: [0xff9ab0, 0xffd0d8, 0xffffff], size: 0.12, y: [0.2, 8], vy: [0.2, 0.5], sway: 0.6, area: 26, opacity: 0.8 },
});
THEMES.giza = maravilla('desierto', {
  nombre: 'Pirámides de Giza', fauna: [{ sp: 'camello', n: 2 }, { sp: 'lagarto', n: 3 }, { sp: 'buitre', n: 3 }, { sp: 'aguila', n: 2 }], desc: 'Tres pirámides sobre las dunas del desierto.',
  bg: 0xf0b878, fog: 0xeaaf6e, fogD: 0.018, suelo: 0xd9a860, muro: 0xb08040, seto: 0xb5793c, cielo: 0xffd49a, terreno: 0xb87c3a,
  decor: [{ kind: 'dune', count: 10, d: [9, 26] }, { kind: 'piedras', count: 6, d: [0.6, 8], s: [0.8, 1.4], c: 0xb89868 }, { kind: 'roca', count: 5, d: [0.8, 8], s: [0.7, 1.2], c: 0xa88858 }],
});

// Superficies de cada mapa: suelo del tablero, terreno exterior y material de los muros/cercas
const TEX = {
  bosque: { floor: 'grass', outer: 'dirt', wall: 'bark' }, desierto: { floor: 'sand', outer: 'sand', wall: 'blocksSand' },
  sakura: { floor: 'grass', outer: 'gravel', wall: 'bark' }, tundra: { floor: 'snow', outer: 'snow', wall: 'blocks' },
  sabana: { floor: 'dry', outer: 'dry', wall: 'bark' }, selva: { floor: 'grass', outer: 'dirt', wall: 'bark' },
  playa: { floor: 'sand', outer: 'sand', wall: 'bark' }, volcan: { floor: 'basalt', outer: 'basalt', wall: 'basalt' },
  montana: { floor: 'grass', outer: 'rock', wall: 'blocks' }, pantano: { floor: 'dirt', outer: 'dirt', wall: 'bark' },
  muralla: { floor: 'grass', outer: 'rock', wall: 'blocks' }, petra: { floor: 'sand', outer: 'rock', wall: 'blocksSand' },
  cristo: { floor: 'grass', outer: 'dirt', wall: 'marble' }, machu: { floor: 'grass', outer: 'rock', wall: 'blocks' },
  chichen: { floor: 'grass', outer: 'dirt', wall: 'blocks' }, coliseo: { floor: 'sand', outer: 'dirt', wall: 'blocksSand' },
  taj: { floor: 'grass', outer: 'gravel', wall: 'marble' }, giza: { floor: 'sand', outer: 'sand', wall: 'blocksSand' },
};

export function applyTheme() {
  if (!THEMES[state.currentTheme]) state.currentTheme = 'bosque';
  const th = THEMES[state.currentTheme];
  const { floorMat, wallMat, bushMat, outerMat } = ctx;

  if (floorMat) floorMat.color.set(th.suelo);
  if (wallMat) wallMat.color.set(th.muro);
  if (bushMat) bushMat.color.set(th.seto);
  if (outerMat) outerMat.color.set(th.terreno);
  ctx.envBase = th.env;
  setEnvIntensity(th.env);

  applySurfaceTextures(TEX[state.currentTheme]);
  buildBorder(state.currentTheme);
  [state.ring, state.camExt] = buildSurround(state.currentTheme);   // recinto de las maravillas (0 en el resto): la cámara fija lo encuadra y el decorado lo rodea
  buildMapDecor(th);
  applyTimeOfDay(state.timeOfDay, true); // luces, cielo, niebla y exposición dependen de la hora

  const btn = document.getElementById('btn-theme');
  if (btn) btn.textContent = '🗺️ MAPA: ' + th.nombre;
}

/** Cambia de mapa por id y lo guarda. */
export function selectMap(id) {
  if (!THEMES[id]) return;
  state.currentTheme = id;
  localStorage.setItem('snake3d_theme', id);
  state.timeOfDay = THEMES[id].startTime ?? 0.4; // cada mapa arranca a su hora característica
  applyTheme();
}

/** Cambia de mapa sin guardarlo como preferencia (lo usa la campaña, que fija el mapa por nivel). */
export function useTheme(id) {
  if (!THEMES[id] || state.currentTheme === id) return;
  state.currentTheme = id;
  state.timeOfDay = THEMES[id].startTime ?? 0.4;
  applyTheme();
}
export const savedTheme = () => (THEMES[localStorage.getItem('snake3d_theme')] ? localStorage.getItem('snake3d_theme') : 'bosque');
