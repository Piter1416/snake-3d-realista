// Audio procedural con Web Audio API (sin archivos externos):
//  · música generativa propia de cada mapa (escala, tempo, instrumentos y percusión locales)
//  · sonido real de cada presa al comerla (chillido, croar, cacareo, crujido...)
//  · llamadas ambientales de la fauna del mapa (pájaros, ranas, águilas...)
//  · cascabel de la serpiente
import { state } from './State.js';

let audioCtx = null;
let master = null, sfxBus = null, musicBus = null, comp = null, noiseBuf = null, reverb = null;
export const audio = {
  soundOn: true,
  musicOn: localStorage.getItem('snake3d_music') !== '0',
  night: 0,          // lo fija Fauna.js (0 = día, 1 = noche)
  fauna: [],         // especies del mapa actual (para las llamadas ambientales)
};

export function initAudio() {
  if (audioCtx) return;
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { /* sin audio */ }
}

// Cadena: sfxBus / musicBus → master → compresor → salida;  música → reverb (sala) → master
function setup() {
  initAudio();
  if (!audioCtx || master) return master;
  master = audioCtx.createGain(); master.gain.value = 0.8;
  comp = audioCtx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
  master.connect(comp).connect(audioCtx.destination);
  sfxBus = audioCtx.createGain(); sfxBus.connect(master);
  musicBus = audioCtx.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);
  // Reverb por convolución con una respuesta sintética (ruido con caída exponencial)
  const len = Math.floor(audioCtx.sampleRate * 2.4), imp = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  reverb = audioCtx.createConvolver(); reverb.buffer = imp;
  const wet = audioCtx.createGain(); wet.gain.value = 0.5;
  reverb.connect(wet).connect(master);
  return master;
}
const getMaster = () => (setup() ? sfxBus : null);
const resume = () => { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); };

/** Volumen general (0–1). */
export function setMasterVolume(v) { if (setup()) master.gain.value = v; }
export function setMusicOn(on) {
  audio.musicOn = on; localStorage.setItem('snake3d_music', on ? '1' : '0');
  if (!on) stopBackgroundMusic(); else if (state.running) startBackgroundMusic();
}

function getNoise() {
  if (!noiseBuf) {
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

// ── Primitivas ──────────────────────────────────────────
/** Tono con envolvente. f2 = glissando final, lp = pasa-bajos, am = trémolo (Hz), vib = vibrato (fracción), g0 = arranque desde f·g0. */
function tone(f, t, dur, { type = 'sine', vol = 0.1, a = 0.008, f2 = null, lp = null, am = 0, vib = 0, vibHz = 5.5, g0 = 0, dest = null } = {}) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type;
  if (g0) { o.frequency.setValueAtTime(f * g0, t); o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.09, dur * 0.4)); }
  else o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  a = Math.min(a, dur * 0.6);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o;
  if (lp) { const fl = audioCtx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; node.connect(fl); node = fl; }
  if (am) {
    const amg = audioCtx.createGain(); amg.gain.value = 0.5;
    const l = audioCtx.createOscillator(), lg = audioCtx.createGain(); l.frequency.value = am; lg.gain.value = 0.5;
    l.connect(lg).connect(amg.gain); node.connect(amg); node = amg; l.start(t); l.stop(t + dur + 0.05);
  }
  if (vib) {
    const l = audioCtx.createOscillator(), lg = audioCtx.createGain(); l.frequency.value = vibHz; lg.gain.value = f * vib;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
  }
  node.connect(g).connect(dest || sfxBus);
  o.start(t); o.stop(t + dur + 0.05);
}

/** Ráfaga de ruido filtrado (f2 = barrido final del filtro). */
function noise(t, dur, { freq = 2000, q = 1, type = 'bandpass', vol = 0.1, f2 = null, a = 0.004, dest = null } = {}) {
  const s = audioCtx.createBufferSource(); s.buffer = getNoise();
  const fl = audioCtx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(freq, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(a, dur * 0.5)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g).connect(dest || sfxBus);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}

export function playBeep(freq, dur, type = 'sine', vol = 0.15) {
  if (!audio.soundOn || !getMaster()) return;
  resume();
  tone(freq, audioCtx.currentTime, dur, { type, vol, a: 0.01 });
}

export function playMelody(name) {
  if (!audio.soundOn) return;
  if (name === 'start') [400, 600, 800, 1000].forEach((f, i) => setTimeout(() => playBeep(f, 0.12, 'sine', 0.12), i * 90));
  if (name === 'gameover') [500, 400, 300, 200].forEach((f, i) => setTimeout(() => playBeep(f, 0.2, 'sine', 0.15), i * 120));
}

// ── Sonido de cada presa al comerla ─────────────────────
const PREY_SFX = {
  manzana: t => { noise(t, 0.07, { freq: 2600, q: 0.8, vol: 0.3 }); noise(t + 0.07, 0.1, { freq: 1600, q: 0.8, vol: 0.26 }); tone(220, t, 0.09, { type: 'triangle', f2: 140, vol: 0.1 }); },
  raton: t => { tone(2600, t, 0.09, { f2: 3800, vol: 0.15 }); tone(3700, t + 0.1, 0.13, { f2: 2400, vol: 0.15 }); },
  conejo: t => { tone(900, t, 0.15, { type: 'triangle', f2: 1600, vol: 0.16 }); tone(110, t, 0.12, { f2: 55, vol: 0.28 }); },
  rana: t => { for (let i = 0; i < 2; i++) tone(180 - i * 25, t + i * 0.15, 0.13, { type: 'sawtooth', f2: 120, vol: 0.17, lp: 800, am: 46 }); },
  pollo: t => { [0, 0.1, 0.2].forEach((d, i) => { tone(720 - i * 70, t + d, 0.08, { type: 'sawtooth', f2: 430, vol: 0.1, lp: 1600 }); noise(t + d, 0.05, { freq: 1300, q: 2, vol: 0.07 }); }); },
  huevo: t => { noise(t, 0.05, { freq: 4500, type: 'highpass', vol: 0.3 }); noise(t + 0.07, 0.07, { freq: 2600, q: 1, vol: 0.2 }); tone(520, t + 0.11, 0.1, { f2: 250, vol: 0.12 }); },
  pez: t => { noise(t, 0.3, { freq: 900, f2: 3400, q: 0.9, vol: 0.25, a: 0.03 }); [0.05, 0.14, 0.22].forEach((d, i) => tone(500 + i * 120, t + d, 0.07, { f2: 900 + i * 150, vol: 0.09 })); },
  lagartija: t => { noise(t, 0.34, { freq: 5200, type: 'highpass', vol: 0.12, a: 0.05 }); noise(t + 0.02, 0.025, { freq: 3000, q: 2, vol: 0.2 }); },
  pajaro: t => { [0, 0.11, 0.22].forEach((d, i) => tone(3000 + i * 260, t + d, 0.08, { f2: 4300 - i * 250, vol: 0.13 })); },
  grillo: t => { for (let i = 0; i < 4; i++) tone(4300, t + i * 0.065, 0.05, { vol: 0.1, a: 0.004 }); },
};

/** Sonido de la presa comida + "gulp" de la serpiente + tintineo de moneda. */
export function playEatSound(key) {
  if (!audio.soundOn || !getMaster()) return;
  resume();
  const t = audioCtx.currentTime;
  tone(200, t, 0.13, { f2: 85, vol: 0.2 });                                   // trago
  (PREY_SFX[key] || PREY_SFX.manzana)(t + 0.02);
  tone(1320, t + 0.16, 0.18, { type: 'triangle', vol: 0.07 });                // moneda
}

// ── Llamadas ambientales de la fauna del mapa ───────────
const CALLS = {
  gorrion: t => { [0, 0.12, 0.24, 0.4].forEach((d, i) => tone(3200 + (i % 2) * 500, t + d, 0.07, { f2: 4200, vol: 0.05 })); },
  loro: t => { tone(1100, t, 0.28, { type: 'sawtooth', f2: 1700, vol: 0.045, lp: 2600, vib: 0.03 }); tone(1500, t + 0.32, 0.2, { type: 'sawtooth', f2: 900, vol: 0.04, lp: 2600 }); },
  aguila: t => { tone(2800, t, 0.7, { f2: 1900, vol: 0.04, vib: 0.05, vibHz: 9 }); tone(2600, t + 0.8, 0.5, { f2: 1700, vol: 0.03, vib: 0.05, vibHz: 9 }); },
  gaviota: t => { [0, 0.28].forEach(d => tone(1900, t + d, 0.3, { type: 'triangle', f2: 1000, vol: 0.05, vib: 0.04, vibHz: 12 })); },
  buho: t => { tone(360, t, 0.45, { vol: 0.06, a: 0.08, f2: 330 }); tone(330, t + 0.6, 0.6, { vol: 0.06, a: 0.08, f2: 290 }); },
  rana: t => { for (let i = 0; i < 3; i++) tone(170, t + i * 0.16, 0.12, { type: 'sawtooth', f2: 120, vol: 0.05, lp: 700, am: 44 }); },
  grulla: t => { tone(900, t, 0.5, { type: 'sawtooth', f2: 700, vol: 0.035, lp: 1800, vib: 0.03 }); },
  garza: t => { tone(240, t, 0.4, { type: 'sawtooth', f2: 160, vol: 0.05, lp: 700, am: 30 }); },
  zorro: t => { tone(900, t, 0.1, { type: 'triangle', f2: 1300, vol: 0.05 }); tone(1100, t + 0.14, 0.12, { type: 'triangle', f2: 1500, vol: 0.05 }); },
  elefante: t => { tone(300, t, 0.9, { type: 'sawtooth', f2: 520, vol: 0.035, lp: 1500, vib: 0.02, a: 0.12 }); },
  camello: t => { tone(160, t, 0.5, { type: 'sawtooth', f2: 110, vol: 0.04, lp: 500, am: 22 }); },
  jaguar: t => { tone(95, t, 0.9, { type: 'sawtooth', f2: 60, vol: 0.05, lp: 350, am: 28, a: 0.12 }); },
  cabra: t => { tone(420, t, 0.55, { type: 'sawtooth', f2: 380, vol: 0.04, lp: 1200, am: 36 }); },
  buitre: t => { noise(t, 0.4, { freq: 700, q: 3, vol: 0.05, a: 0.05 }); },
};
const NIGHT_ONLY = new Set(['buho']);

/** Especies del mapa (las que tienen voz) para las llamadas ambientales. */
export function setAmbientFauna(list) { audio.fauna = list.filter(sp => CALLS[sp]); }

// ── Música generativa por mapa ──────────────────────────
// scale: grados en semitonos · prog: grados de cada compás · lead: instrumento melódico · perc: patrón de percusión
const SC = {
  pent: [0, 2, 4, 7, 9], pentMin: [0, 3, 5, 7, 10], hira: [0, 2, 3, 7, 8], insen: [0, 1, 5, 7, 8],
  phrygDom: [0, 1, 4, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], major: [0, 2, 4, 5, 7, 9, 11],
  phryg: [0, 1, 3, 5, 7, 8, 10], bhairav: [0, 1, 4, 5, 7, 8, 11],
};
const PROFILES = {
  bosque:   { root: 57, scale: SC.pent,     bpm: 76,  lead: 'flute',   pad: 'sine',     perc: 'soft',    dens: 0.4,  prog: [0, 3, 1, 2], arp: 'koto', arpP: 0.35 },
  desierto: { root: 52, scale: SC.pentMin,  bpm: 88,  lead: 'pluck',   pad: 'sawtooth', perc: 'soft',    dens: 0.45, prog: [0, 0, 3, 2], arp: 'pluck', arpP: 0.4 },
  sakura:   { root: 62, scale: SC.insen,    bpm: 68,  lead: 'koto',    pad: 'sine',     perc: 'none',    dens: 0.42, prog: [0, 2, 1, 3], arp: 'bell', arpP: 0.3 },
  tundra:   { root: 60, scale: SC.lydian,   bpm: 62,  lead: 'bell',    pad: 'sine',     perc: 'none',    dens: 0.3,  prog: [0, 4, 3, 5], arp: 'bell', arpP: 0.45 },
  sabana:   { root: 55, scale: SC.pent,     bpm: 100, lead: 'marimba', pad: 'triangle', perc: 'drum',    dens: 0.55, prog: [0, 3, 4, 3], arp: 'marimba', arpP: 0.4 },
  selva:    { root: 57, scale: SC.pentMin,  bpm: 104, lead: 'marimba', pad: 'triangle', perc: 'tribal',  dens: 0.55, prog: [0, 2, 3, 1], arp: 'marimba', arpP: 0.4 },
  playa:    { root: 60, scale: SC.major,    bpm: 96,  lead: 'pluck',   pad: 'triangle', perc: 'shaker',  dens: 0.5,  prog: [0, 3, 4, 3], arp: 'pluck', arpP: 0.5 },
  volcan:   { root: 40, scale: SC.phryg,    bpm: 82,  lead: 'brass',   pad: 'sawtooth', perc: 'taiko',   dens: 0.28, prog: [0, 1, 0, 3] },
  montana:  { root: 57, scale: SC.dorian,   bpm: 72,  lead: 'flute',   pad: 'sine',     perc: 'soft',    dens: 0.38, prog: [0, 3, 4, 0], arp: 'koto', arpP: 0.3 },
  pantano:  { root: 50, scale: SC.dorian,   bpm: 62,  lead: 'bell',    pad: 'sine',     perc: 'none',    dens: 0.24, prog: [0, 3, 0, 5] },
  // Maravillas: música característica de cada lugar
  muralla:  { root: 62, scale: SC.pent,     bpm: 78,  lead: 'koto',    pad: 'sine',     perc: 'taiko',   dens: 0.55, prog: [0, 2, 3, 1], arp: 'koto', arpP: 0.6, grace: 0.3, gong: true, flute2: true },
  petra:    { root: 50, scale: SC.phrygDom, bpm: 92,  lead: 'ney',     pad: 'sawtooth', perc: 'darbuka', dens: 0.55, prog: [0, 0, 1, 0], drone: true, arp: 'oud', arpP: 0.4, grace: 0.45 },
  cristo:   { root: 55, scale: SC.major,    bpm: 104, lead: 'pluck',   pad: 'triangle', perc: 'samba',   dens: 0.55, prog: [1, 4, 0, 0], arp: 'pluck', arpP: 0.65 },
  machu:    { root: 57, scale: SC.pentMin,  bpm: 84,  lead: 'quena',   pad: 'sine',     perc: 'bombo',   dens: 0.5,  prog: [0, 3, 2, 4], arp: 'charango', arpP: 0.8, grace: 0.2 },
  chichen:  { root: 45, scale: SC.pentMin,  bpm: 88,  lead: 'ocarina', pad: 'sawtooth', perc: 'tribal',  dens: 0.42, prog: [0, 0, 2, 3], drone: true, arp: 'marimba', arpP: 0.3, gong: true },
  coliseo:  { root: 50, scale: SC.dorian,   bpm: 90,  lead: 'brass',   pad: 'sawtooth', perc: 'march',   dens: 0.4,  prog: [0, 3, 4, 0], arp: 'pluck', arpP: 0.25 },
  taj:      { root: 52, scale: SC.bhairav,  bpm: 70,  lead: 'sitar',   pad: 'sine',     perc: 'tabla',   dens: 0.5,  prog: [0, 0, 3, 0], drone: true, arp: 'sitar', arpP: 0.35, grace: 0.5 },
  giza:     { root: 50, scale: SC.phrygDom, bpm: 84,  lead: 'ney',     pad: 'sawtooth', perc: 'darbuka', dens: 0.5,  prog: [0, 1, 0, 0], drone: true, arp: 'oud', arpP: 0.35, grace: 0.4, gong: true },
};
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

const LEAD = {
  pluck:   (f, t, d, v, o) => { tone(f, t, Math.max(d, 0.5), { type: 'triangle', vol: v * 1.1, a: 0.004, lp: 3200, dest: o }); tone(f * 2, t, 0.25, { vol: v * 0.3, a: 0.003, dest: o }); },
  koto:    (f, t, d, v, o) => { tone(f, t, 0.9, { type: 'triangle', vol: v * 1.2, a: 0.002, lp: 4000, g0: 1.03, dest: o }); tone(f * 3, t, 0.18, { vol: v * 0.25, a: 0.002, dest: o }); },
  oud:     (f, t, d, v, o) => { tone(f, t, 0.8, { type: 'sawtooth', vol: v * 0.7, a: 0.003, lp: 2000, g0: 0.96, dest: o }); tone(f * 2, t, 0.3, { type: 'triangle', vol: v * 0.3, dest: o }); },
  sitar:   (f, t, d, v, o) => { tone(f, t, 1.3, { type: 'sawtooth', vol: v * 0.65, a: 0.003, lp: 2600, g0: 0.94, dest: o }); tone(f * 2.01, t, 0.6, { type: 'square', vol: v * 0.12, lp: 3500, dest: o }); },
  flute:   (f, t, d, v, o) => { tone(f, t, Math.max(d, 0.7), { vol: v * 1.1, a: 0.07, vib: 0.006, dest: o }); noise(t, Math.max(d, 0.6), { freq: f * 2, q: 4, vol: v * 0.12, a: 0.06, dest: o }); },
  bell:    (f, t, d, v, o) => { tone(f, t, 2.2, { vol: v, a: 0.004, dest: o }); tone(f * 2.76, t, 1, { vol: v * 0.3, a: 0.004, dest: o }); tone(f * 5.4, t, 0.4, { vol: v * 0.12, a: 0.004, dest: o }); },
  marimba: (f, t, d, v, o) => { tone(f, t, 0.4, { vol: v * 1.4, a: 0.003, dest: o }); tone(f * 4, t, 0.08, { vol: v * 0.5, a: 0.002, dest: o }); },
  ney:     (f, t, d, v, o) => { tone(f, t, Math.max(d, 0.8), { type: 'triangle', vol: v * 1.0, a: 0.05, vib: 0.01, vibHz: 6, dest: o }); noise(t, Math.max(d, 0.7), { freq: f * 2.5, q: 5, vol: v * 0.2, a: 0.05, dest: o }); },
  quena:   (f, t, d, v, o) => { tone(f, t, Math.max(d, 0.8), { vol: v * 1.1, a: 0.09, vib: 0.008, vibHz: 5, dest: o }); noise(t, Math.max(d, 0.6), { freq: f * 3, q: 3, vol: v * 0.22, a: 0.08, dest: o }); },
  ocarina: (f, t, d, v, o) => { tone(f, t, Math.max(d, 0.6), { vol: v * 1.2, a: 0.03, vib: 0.004, dest: o }); tone(f * 2, t, 0.3, { vol: v * 0.1, dest: o }); },
  charango:(f, t, d, v, o) => { tone(f * 2, t, 0.22, { type: 'triangle', vol: v * 0.9, a: 0.002, lp: 5000, dest: o }); },
  brass:   (f, t, d, v, o) => { tone(f, t, Math.max(d, 1), { type: 'sawtooth', vol: v * 0.55, a: 0.1, lp: 1300, dest: o }); tone(f * 1.005, t, Math.max(d, 1), { type: 'sawtooth', vol: v * 0.45, a: 0.12, lp: 1100, dest: o }); },
};

const PERC = {
  none: () => {},
  samba: (s, t, o) => {
    if (s === 0 || s === 4) tone(80, t, 0.3, { f2: 50, vol: 0.28, dest: o });            // surdo
    if (s === 2 || s === 6) tone(95, t, 0.15, { f2: 60, vol: 0.12, dest: o });
    noise(t, 0.04, { freq: 7500, type: 'highpass', vol: s % 2 ? 0.05 : 0.03, dest: o });  // ganzá
    if ([1, 3, 5, 6].includes(s)) noise(t, 0.04, { freq: 3800, q: 4, vol: 0.07, dest: o }); // tamborim
  },
  march: (s, t, o) => {
    if (s === 0 || s === 4) tone(85, t, 0.4, { f2: 50, vol: 0.3, dest: o });              // timbal
    if ([2, 3, 6, 7].includes(s)) noise(t, 0.06, { freq: 2800, q: 1, vol: 0.1, dest: o }); // caja
  },
  tabla: (s, t, o) => {
    if (s === 0 || s === 4) tone(110, t, 0.4, { f2: 150, vol: 0.22, dest: o });            // dha grave que sube
    if ([2, 3, 5, 7].includes(s)) tone(520 + (s % 3) * 60, t, 0.1, { f2: 400, vol: 0.09, dest: o });
    if (s === 6) noise(t, 0.05, { freq: 3500, q: 4, vol: 0.09, dest: o });
  },
  bombo: (s, t, o) => {
    if (s === 0 || s === 3 || s === 4) tone(75, t, 0.28, { f2: 48, vol: s === 0 ? 0.3 : 0.18, dest: o });
    if (s === 6) tone(130, t, 0.12, { f2: 90, vol: 0.1, dest: o });
    if (s % 2) noise(t, 0.05, { freq: 6000, type: 'highpass', vol: 0.04, dest: o });      // semillas
  },
  tribal: (s, t, o) => {
    if ([0, 3, 4, 7].includes(s)) tone([120, 0, 0, 150, 100, 0, 0, 130][s], t, 0.22, { f2: 60, vol: 0.22, dest: o });
    if ([2, 5, 6].includes(s)) noise(t, 0.05, { freq: 5000, q: 2, vol: 0.06, dest: o });
  },
  soft: (s, t, o) => { if (s === 0) tone(120, t, 0.28, { f2: 60, vol: 0.2, dest: o }); if (s === 4) tone(105, t, 0.22, { f2: 55, vol: 0.12, dest: o }); },
  drum: (s, t, o) => {
    if (s === 0 || s === 3 || s === 6) tone(s === 3 ? 170 : 130, t, 0.2, { f2: 70, vol: s === 0 ? 0.24 : 0.14, dest: o });
    if (s % 2) noise(t, 0.04, { freq: 7000, type: 'highpass', vol: 0.04, dest: o });
  },
  shaker: (s, t, o) => {
    noise(t, 0.05, { freq: 7500, type: 'highpass', vol: s % 2 ? 0.025 : 0.045, dest: o });
    if (s === 0 || s === 5) tone(100, t, 0.2, { f2: 55, vol: 0.14, dest: o });
  },
  taiko: (s, t, o) => {
    if (s === 0) { tone(90, t, 0.55, { f2: 36, vol: 0.34, dest: o }); noise(t, 0.12, { freq: 400, type: 'lowpass', vol: 0.18, dest: o }); }
    if (s === 4) tone(100, t, 0.4, { f2: 42, vol: 0.2, dest: o });
    if (s === 6 && Math.random() < 0.4) tone(120, t, 0.25, { f2: 60, vol: 0.12, dest: o });
  },
  darbuka: (s, t, o) => {
    if (s === 0 || s === 4) tone(135, t, 0.22, { f2: 75, vol: 0.22, dest: o });
    if (s === 2 || s === 3 || s === 6) noise(t, 0.045, { freq: 3500, q: 3, vol: 0.1, dest: o });
    if (s === 5 || s === 7) noise(t, 0.04, { freq: 4200, q: 3, vol: 0.06, dest: o });
  },
};

let mus = null;
const noteOf = (p, deg) => { const n = p.scale.length; return p.root + p.scale[((deg % n) + n) % n] + 12 * Math.floor(deg / n); };

function newPhrase(p) {
  const pool = [0, 0, 2, 2, 4, 1, 3, -1, 5], ph = [];
  for (let s = 0; s < 8; s++) ph.push(Math.random() < p.dens * (s % 2 ? 0.7 : 1.25) ? pool[(Math.random() * pool.length) | 0] : null);
  if (ph[0] == null) ph[0] = 0;
  return ph;
}

function playStep(m, t) {
  const p = m.prof, s = m.step, eighth = 30 / p.bpm, o = m.bus;
  const root = p.prog[m.bar % p.prog.length];
  if (s === 0) {
    if (m.bar % 4 === 0) m.phrase = newPhrase(p);
    else m.phrase = m.phrase.map(x => (Math.random() < 0.2 ? (Math.random() < 0.5 ? null : [0, 2, 4, 1][(Math.random() * 4) | 0]) : x));
    // colchón de acordes (apilados por grados de la escala) + bajo
    const barLen = eighth * 8;
    for (const k of [0, 2, 4]) {
      const f = mtof(noteOf(p, root + k));
      const sine = p.pad === 'sine' || p.pad === 'triangle';
      tone(f, t, barLen + 0.4, { type: p.pad, vol: sine ? 0.04 : 0.016, a: Math.min(1.2, barLen * 0.35), lp: sine ? null : 900, dest: o });
    }
    tone(mtof(noteOf(p, root) - 12), t, barLen * 0.9, { type: 'sine', vol: 0.14, a: 0.03, dest: o });
    if (p.drone) { tone(mtof(p.root - 12), t, barLen + 0.5, { type: 'sine', vol: 0.07, a: 1, dest: o }); tone(mtof(p.root - 5), t, barLen + 0.5, { type: 'sine', vol: 0.04, a: 1, dest: o }); }
  }
  // Gong / gran golpe resonante al inicio de cada frase de 4 compases
  if (s === 0 && p.gong && m.bar % 4 === 0) for (const k of [1, 1.51, 2.34, 3.1]) tone(mtof(p.root - 12) * k, t, 3.5, { vol: 0.05 / k, a: 0.01, dest: o });
  // Arpegio: da movimiento continuo bajo la melodía (más presente en la sección B de cada 8 compases)
  if (p.arp && Math.random() < (p.arpP || 0.4) * (m.bar % 8 >= 4 ? 1.3 : 0.8)) {
    const k = [0, 2, 4, 2, 4, 2, 0, 2][s];
    LEAD[p.arp](mtof(noteOf(p, root + k) + (p.arp === 'charango' ? 12 : 0)), t, eighth, 0.05, o);
  }
  if (s === 4 && p.perc !== 'none') tone(mtof(noteOf(p, root) - 12), t, eighth * 3, { type: 'sine', vol: 0.09, a: 0.02, dest: o });
  const off = m.phrase[s];
  if (off != null) {
    let len = 1; while (s + len < 8 && m.phrase[s + len] == null && len < 3) len++;
    const hi = m.bar % 8 >= 4 && Math.random() < 0.3 ? 12 : 0;       // en la sección B la melodía a veces sube una octava
    if (p.grace && Math.random() < p.grace) LEAD[p.lead](mtof(noteOf(p, root + off + 1) + 12), t - 0.07, 0.12, 0.05, o);   // nota de adorno
    LEAD[p.lead](mtof(noteOf(p, root + off) + 12 + hi), t, len * eighth, 0.085, o);
    if (p.flute2 && Math.random() < 0.3) LEAD.flute(mtof(noteOf(p, root + off + 2) + 12), t + eighth, eighth * 2, 0.04, o);
  }
  PERC[p.perc](s, t, o);
}

function tick() {
  if (!mus || !audioCtx) return;
  const live = state.running && !state.paused && !state.gameOverState && audio.soundOn && audio.musicOn;
  const now = audioCtx.currentTime;
  if (live !== mus.live) { mus.live = live; mus.bus.gain.setTargetAtTime(live ? 1 : 0, now, live ? 0.4 : 0.25); }
  if (!live) { mus.next = Math.max(mus.next, now + 0.1); return; }
  const eighth = 30 / mus.prof.bpm;
  while (mus.next < now + 0.45) {
    playStep(mus, mus.next);
    mus.next += eighth;
    if (++mus.step >= 8) { mus.step = 0; mus.bar++; }
  }
  // llamada ambiental de la fauna del mapa
  if (now > mus.nextAmb && audio.fauna.length) {
    mus.nextAmb = now + 7 + Math.random() * 9;
    const sp = audio.fauna[(Math.random() * audio.fauna.length) | 0];
    const ok = NIGHT_ONLY.has(sp) ? audio.night > 0.5 : audio.night < 0.8;
    if (ok) CALLS[sp](now + 0.05);
  }
}

export function startBackgroundMusic() {
  stopBackgroundMusic();
  if (!audio.soundOn || !audio.musicOn || !setup()) return;
  resume();
  const prof = PROFILES[state.currentTheme] || PROFILES.bosque, now = audioCtx.currentTime;
  const bus = audioCtx.createGain(); bus.gain.value = 0.0001; bus.connect(musicBus);
  const send = audioCtx.createGain(); send.gain.value = 0.55; bus.connect(send).connect(reverb);   // parte de la música pasa por la reverb
  mus = { prof, bus, send, next: now + 0.2, step: 0, bar: 0, phrase: newPhrase(prof), live: false, nextAmb: now + 5, timer: setInterval(tick, 120) };
  tick();
}

export function stopBackgroundMusic() {
  if (!mus) return;
  const m = mus; mus = null;
  clearInterval(m.timer);
  if (audioCtx) m.bus.gain.setTargetAtTime(0, audioCtx.currentTime, 0.12);
  setTimeout(() => { try { m.bus.disconnect(); m.send.disconnect(); } catch (_) { /* ya desconectado */ } }, 1500);
}

// ── Cascabel procedural ─────────────────────────────────
// Ruido blanco → BandPass (4–6 kHz) → AM con LFO rápido → envolvente por golpes → master.
/**
 * Ráfaga de cascabel.
 * @param intensity volumen de pico (0–1), @param hits golpes (3–5 normal), @param spacing s entre golpes
 * @param freq centro del filtro (Hz), @param lfo velocidad del traqueteo (15–25 Hz)
 */
export function createRattleSound({ intensity = 0.3, hits = 4, spacing = 0.09, freq = 5000, lfo = 20 } = {}) {
  if (!audio.soundOn) return;
  const out = getMaster();
  if (!out) return;
  resume();
  const t0 = audioCtx.currentTime, total = hits * spacing + 0.18;

  const src = audioCtx.createBufferSource();
  src.buffer = getNoise(); src.loop = true;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 10;

  // AM: ganancia base 0.6 modulada ±0.4 por un LFO
  const am = audioCtx.createGain(); am.gain.value = 0.6;
  const lfoOsc = audioCtx.createOscillator(); lfoOsc.frequency.value = lfo;
  const lfoDepth = audioCtx.createGain(); lfoDepth.gain.value = 0.4;
  lfoOsc.connect(lfoDepth).connect(am.gain);

  // Envolvente: ataque 5 ms, decaimiento ~110 ms, repetido por golpe
  const env = audioCtx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  for (let i = 0; i < hits; i++) {
    const t = t0 + i * spacing, peak = intensity * (1 - i * 0.08);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.005 + 0.11);
  }

  src.connect(bp).connect(am).connect(env).connect(out);
  src.start(t0); lfoOsc.start(t0);
  src.stop(t0 + total); lfoOsc.stop(t0 + total);
}
