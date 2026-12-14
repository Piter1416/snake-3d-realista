// Ciclo día/noche: sol y luna en arco, cielo con shader (gradiente + sol + luna + estrellas),
// y applyTimeOfDay(t) que interpola luces, niebla, exposición y entorno.
// Convención: t ∈ [0,1) → 0 = medianoche, 0.25 = amanecer, 0.5 = mediodía, 0.75 = atardecer.
import * as THREE from 'three';
import { state, GRID } from '../core/State.js';
import { ctx } from './Scene.js';
import { THEMES } from './Maps.js';
import { LIGHT, setEnvIntensity } from './Materials.js';
import { setDecorTime } from './Decor.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const DEFAULT_SKY = {
  day:   [0x3f7fd0, 0xbfe0f5],
  dusk:  [0x2b3a6b, 0xff8a5c],
  night: [0x050a1c, 0x0f1a38],
};
const SUNRISE = new THREE.Color(0xff8a45);
const MOON_COLOR = new THREE.Color(0x9bb8ff);

let sky = null;
let lastApplied = -1, lastClockMinute = -1;
const lastSunDir = new THREE.Vector3();
let timeListener = null;
const _sunDir = new THREE.Vector3(), _moonDir = new THREE.Vector3();
const cA = new THREE.Color(), cB = new THREE.Color(), cZenith = new THREE.Color(), cHorizon = new THREE.Color(), cSun = new THREE.Color();

/** Cúpula de cielo (shader simple, 1 draw call). */
export function initSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 0.9, 0.7) },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uNight: { value: 0 }, uSunVis: { value: 1 }, uMoonVis: { value: 0 }, uTime: { value: 0 },
    },
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uZenith, uHorizon, uSunDir, uSunColor, uMoonDir;
      uniform float uNight, uSunVis, uMoonVis, uTime;
      varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.6));
        float sd = max(dot(d, uSunDir), 0.0);
        col += uSunColor * (pow(sd, 8.0) * 0.25 + pow(sd, 200.0) * 0.8) * uSunVis;
        col += uSunColor * smoothstep(0.9995, 0.9998, sd) * 3.0 * uSunVis;
        float md = dot(d, uMoonDir);
        col += vec3(0.85, 0.9, 1.0) * smoothstep(0.9992, 0.9996, md) * 1.6 * uMoonVis;
        col += vec3(0.5, 0.6, 0.9) * pow(max(md, 0.0), 60.0) * 0.25 * uMoonVis;
        vec3 sp = floor(d * 300.0);
        float s = hash(sp);
        float star = step(0.9965, s) * smoothstep(0.02, 0.3, d.y);
        col += vec3(star * (0.6 + 0.4 * sin(uTime * 2.0 + s * 50.0))) * uNight;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), mat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  ctx.scene.add(sky);
  ctx.sky = sky;
}

/** Callback para que la UI se entere de la hora (slider/reloj). */
export function setTimeListener(fn) { timeListener = fn; }

export function formatClock(t) {
  const m = Math.floor(((t % 1) * 24 * 60)) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

// Mezcla de tres paletas (noche → crepúsculo → día) según la elevación del sol
function skyColors(th, e) {
  const sk = th.sky || DEFAULT_SKY;
  const k1 = smooth(-0.22, 0.0, e), k2 = smooth(0.02, 0.3, e);
  for (const [idx, out] of [[0, cZenith], [1, cHorizon]]) {
    out.set(sk.night[idx]).lerp(cB.set(sk.dusk[idx]), k1).lerp(cB.set(sk.day[idx]), k2);
  }
}

/** Interpola sol, luna, cielo, niebla, exposición y luz ambiental para la hora t. */
export function applyTimeOfDay(t, force = false) {
  if (!ctx.sunLight || !sky) return;
  if (!force && Math.abs(t - lastApplied) < 0.0003) return;
  lastApplied = t;

  const th = THEMES[state.currentTheme] || THEMES.bosque;
  const dayAmount = th.dayAmount ?? 1;
  const a = (t - 0.25) * Math.PI * 2, e = Math.sin(a);
  _sunDir.set(Math.cos(a), e, 0.35).normalize();
  _moonDir.copy(_sunDir).negate();
  _moonDir.z = -0.25; _moonDir.normalize();

  const dayF = smooth(-0.05, 0.35, e) * dayAmount + (1 - dayAmount) * 0.25 * smooth(-0.1, 0.4, e);
  const sunF = smooth(-0.02, 0.22, e) * dayAmount;
  const moonF = smooth(-0.02, 0.25, -e);
  const nightF = 1 - smooth(-0.18, 0.08, e);

  // Cielo y niebla
  skyColors(th, e);
  const u = sky.material.uniforms;
  u.uZenith.value.copy(cZenith); u.uHorizon.value.copy(cHorizon);
  u.uSunDir.value.copy(_sunDir); u.uMoonDir.value.copy(_moonDir);
  cSun.copy(SUNRISE).lerp(cB.set(th.sol), smooth(0.0, 0.45, e));
  u.uSunColor.value.copy(cSun);
  u.uNight.value = nightF; u.uSunVis.value = smooth(-0.04, 0.03, e) * dayAmount;
  u.uMoonVis.value = smooth(-0.05, 0.1, -e);
  u.uTime.value = performance.now() / 1000;
  ctx.scene.fog.color.copy(cHorizon);
  ctx.scene.fog.density = th.fogD * (1 + 0.4 * nightF) * Math.sqrt(15 / Math.max(15, GRID)) * (state.inMenu || state.camMode === 'primera' ? 1 : 0.3);   // tableros grandes: menos niebla
  if (!ctx.scene.background || !ctx.scene.background.isColor) ctx.scene.background = new THREE.Color();
  ctx.scene.background.copy(cHorizon);

  // Sol: cálido al amanecer/atardecer, blanco-amarillo al mediodía
  const { sunLight, moonLight, hemiLight, fillLight, renderer } = ctx;
  sunLight.color.copy(cSun);
  sunLight.intensity = th.solI * LIGHT.sun * sunF;
  sunLight.shadow.autoUpdate = sunF > 0.02;

  // Luna: azul frío, activa cuando el sol está bajo el horizonte
  moonLight.color.copy(MOON_COLOR);
  moonLight.intensity = (th.moonI ?? 0.55) * LIGHT.sun * moonF;
  moonLight.shadow.autoUpdate = moonF > 0.02;

  // Las luces solo se reposicionan si se movieron ≥ 2° (evita recalcular la proyección de sombra a cada frame)
  if (force || _sunDir.dot(lastSunDir) < 0.99939) {
    lastSunDir.copy(_sunDir);
    sunLight.position.copy(_sunDir).multiplyScalar(40);
    moonLight.position.copy(_moonDir).multiplyScalar(40);
  }

  // Luz ambiental
  hemiLight.color.copy(cHorizon).lerp(cB.set(th.cielo), 0.35);
  hemiLight.groundColor.set(th.terreno).multiplyScalar(0.35 + 0.65 * dayF);
  hemiLight.intensity = th.hemis * LIGHT.hemi * (0.3 + 0.7 * dayF);
  fillLight.intensity = th.hemis * 0.25 * LIGHT.sun * (0.2 + 0.8 * dayF);
  setEnvIntensity((ctx.envBase ?? LIGHT.env) * (0.3 + 0.7 * dayF));
  renderer.toneMappingExposure = th.exposure * (1.12 - 0.12 * dayF);
  if (ctx.starsMesh) ctx.starsMesh.visible = false; // las estrellas las dibuja el cielo

  setDecorTime({ night: nightF, sun: sunF });

  // Reloj / UI
  const minute = Math.floor(t * 1440);
  if (minute !== lastClockMinute) {
    lastClockMinute = minute;
    const clock = document.getElementById('clock');
    if (clock) clock.textContent = formatClock(t);
    if (timeListener) timeListener(t);
  }
}

/** Avance automático del reloj (dt en segundos). */
export function updateDayNight(dt) {
  if (state.autoDayNight) state.timeOfDay = (state.timeOfDay + dt / state.dayLength) % 1;
  applyTimeOfDay(state.timeOfDay);
}
