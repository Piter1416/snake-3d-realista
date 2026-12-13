// Audio procedural con Web Audio API (sin archivos externos).
import { state } from './State.js';

let audioCtx = null;
let backgroundMusic = null;
export const audio = { soundOn: true };

export function initAudio() {
  if (audioCtx) return;
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { /* sin audio */ }
}

export function playBeep(freq, dur, type = 'sine', vol = 0.15) {
  if (!audio.soundOn) return;
  initAudio();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.value = freq;
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(vol, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain).connect(getMaster());
  osc.start(now); osc.stop(now + dur + 0.02);
}

export function playMelody(name) {
  if (!audio.soundOn) return;
  if (name === 'start') [400, 600, 800, 1000].forEach((f, i) => setTimeout(() => playBeep(f, 0.12, 'sine', 0.12), i * 90));
  if (name === 'gameover') [500, 400, 300, 200].forEach((f, i) => setTimeout(() => playBeep(f, 0.2, 'sine', 0.15), i * 120));
}

export function startBackgroundMusic() {
  stopBackgroundMusic();
  if (!audio.soundOn) return;
  const notes = [262, 330, 392, 330, 262, 330, 392, 523];
  let i = 0;
  backgroundMusic = setInterval(() => {
    if (!audio.soundOn || !state.running || state.paused || state.gameOverState) return;
    playBeep(notes[i % notes.length], 0.18, 'sine', 0.05);
    i++;
  }, 500);
}

export function stopBackgroundMusic() {
  if (backgroundMusic) { clearInterval(backgroundMusic); backgroundMusic = null; }
}

// ── Cascabel procedural ─────────────────────────────────
// Ruido blanco → BandPass (4–6 kHz) → AM con LFO rápido → envolvente por golpes → master.
let master = null, noiseBuf = null;

function getMaster() {
  initAudio();
  if (!audioCtx) return null;
  if (!master) { master = audioCtx.createGain(); master.gain.value = 1; master.connect(audioCtx.destination); }
  return master;
}

/** Volumen general (0–1) para efectos como el cascabel. */
export function setMasterVolume(v) { if (getMaster()) master.gain.value = v; }

function getNoise() {
  if (!noiseBuf) {
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/**
 * Ráfaga de cascabel.
 * @param intensity volumen de pico (0–1), @param hits golpes (3–5 normal), @param spacing s entre golpes
 * @param freq centro del filtro (Hz), @param lfo velocidad del traqueteo (15–25 Hz)
 */
export function createRattleSound({ intensity = 0.3, hits = 4, spacing = 0.09, freq = 5000, lfo = 20 } = {}) {
  if (!audio.soundOn) return;
  const out = getMaster();
  if (!out) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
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
