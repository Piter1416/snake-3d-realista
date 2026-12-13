// Mapas: cada uno define cielo, niebla, luz, materiales, vegetación y partículas.
import * as THREE from 'three';
import { state } from '../core/State.js';
import { ctx } from './Scene.js';
import { setEnvIntensity, LIGHT } from './Materials.js';
import { buildMapDecor } from './Decor.js';
import { applyTimeOfDay } from './DayNightCycle.js';

export const THEMES = {
  bosque: {
    nombre: 'Bosque ancestral', desc: 'Niebla suave, luz filtrada entre los pinos y luciérnagas.',
    bg: 0x8fb8a0, fog: 0x86b09a, fogD: 0.032, suelo: 0x5f9d52, muro: 0x5a5a48, seto: 0x2f6b3a,
    cielo: 0xcfe8d0, terreno: 0x35552f, hemis: 0.8, sol: 0xfff1c4, solI: 1.5, sunDir: [12, 22, 8],
    estrellas: false, particulas: 0xd8ff7a, exposure: 1.05, env: 0.6, startTime: 0.38,
    sky: { day: [0x4a86c8, 0xb5dcc6], dusk: [0x3a4a7a, 0xf0a070], night: [0x050b1a, 0x14243a] },
    decor: [
      { kind: 'pino', count: 34, d: [1.4, 9], s: [0.9, 1.7] },
      { kind: 'bush', count: 18, d: [0.5, 5], s: [0.7, 1.2] },
      { kind: 'rock', count: 8, d: [0.8, 6], s: [0.6, 1.1] },
    ],
    rays: true,
    ambient: { shape: 'sphere', glow: true, count: 36, colors: [0xd8ff7a, 0xfff2a0], size: 0.05, y: [0.4, 3.2], vy: [-0.08, 0.08], sway: 0.35, area: 26, opacity: 0.95 },
  },
  desierto: {
    nombre: 'Desierto al atardecer', desc: 'Sol bajo, sombras largas, dunas y polvo dorado.',
    bg: 0xeaa36a, fog: 0xe69a62, fogD: 0.02, suelo: 0xd9a05b, muro: 0x9c6b3a, seto: 0xb5793c,
    cielo: 0xffc48a, terreno: 0xb5703a, hemis: 0.65, sol: 0xff9a4d, solI: 2.0, sunDir: [32, 8, 14],
    estrellas: false, particulas: 0xf4d03f, exposure: 1.1, env: 0.5, startTime: 0.73,
    sky: { day: [0x6fa0d6, 0xf2cfa0], dusk: [0x6a4a7a, 0xff8f50], night: [0x0a0f25, 0x2a2540] },
    decor: [
      { kind: 'dune', count: 11, d: [8, 24] },
      { kind: 'cactus', count: 15, d: [1.5, 8], s: [0.9, 1.6] },
      { kind: 'rock', count: 12, d: [1, 9], s: [0.7, 1.4] },
    ],
    ambient: { shape: 'sphere', count: 80, colors: [0xf4d9a0, 0xffe6b0], size: 0.035, y: [0.2, 3.5], vy: [0.0, 0.05], sway: 0.25, wind: 1.1, area: 30, opacity: 0.55 },
  },
  sakura: {
    nombre: 'Templo de sakura', desc: 'Pétalos cayendo, linternas de piedra y un estanque sereno.',
    bg: 0xf6c9d6, fog: 0xf3cfdb, fogD: 0.016, suelo: 0xd8c9bd, muro: 0x7a5a4a, seto: 0xf4a6bf,
    cielo: 0xffd9e6, terreno: 0xe3b8c4, hemis: 0.85, sol: 0xfff0e0, solI: 1.3, sunDir: [10, 18, 16],
    estrellas: false, particulas: 0xffb6c8, exposure: 1.05, env: 0.65, pond: 0x2a5f7a, startTime: 0.33,
    sky: { day: [0x8db8ee, 0xffe0ea], dusk: [0x6a5a9a, 0xffa0a0], night: [0x0c1030, 0x2a2048] },
    decor: [
      { kind: 'sakura', count: 20, d: [1.5, 9], s: [0.9, 1.5] },
      { kind: 'lantern' },
      { kind: 'rock', count: 8, d: [1, 7], s: [0.6, 1.0] },
    ],
    ambient: { shape: 'plane', count: 70, colors: [0xffb6c8, 0xffd0e0, 0xffffff], size: 0.14, y: [0.2, 9], vy: [0.25, 0.6], sway: 0.6, area: 26, opacity: 0.85 },
  },
  tundra: {
    nombre: 'Tundra nocturna', desc: 'Aurora boreal, nieve fina y luz de luna azulada.',
    bg: 0x0b1530, fog: 0x101d40, fogD: 0.02, suelo: 0xdfe9f2, muro: 0x8fa9c4, seto: 0x9fc3d8,
    cielo: 0x1b2a55, terreno: 0x9db4cc, hemis: 0.4, sol: 0x8fb2ff, solI: 1.1, sunDir: [-14, 20, -9],
    estrellas: true, particulas: 0xe0f8f8, exposure: 1.0, env: 0.3, aurora: true, startTime: 0.0, dayAmount: 0.3, moonI: 1.1,
    sky: { day: [0x24407a, 0x6a86b8], dusk: [0x2a2f66, 0xc07a8a], night: [0x04081c, 0x0e1a3c] },
    decor: [
      { kind: 'pinoNieve', count: 30, d: [1.4, 9], s: [0.9, 1.7] },
      { kind: 'rock', count: 12, d: [0.8, 8], s: [0.6, 1.2] },
    ],
    ambient: { shape: 'sphere', count: 110, colors: [0xffffff, 0xdcefff], size: 0.045, y: [0, 11], vy: [0.5, 1.0], sway: 0.4, wind: 0.3, area: 26, opacity: 0.85 },
  },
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
