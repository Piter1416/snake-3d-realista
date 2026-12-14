// Decorado de los mapas: vegetación/rocas instanciadas, linternas, estanque, rayos de luz,
// aurora boreal y partículas ambientales. Todo en pocos draw calls (InstancedMesh + geometrías fusionadas).
import * as THREE from 'three';
import { GRID, state } from '../core/State.js';
import { inSurround } from './Surround.js';
import { ctx, _dummy } from './Scene.js';
import { stdMat, physMat, disposeMat, detailMat } from './Materials.js';
import { waterNormal } from './Textures.js';
import { FLORA, lanternGlowGeo, volcanGlowGeo } from './Models.js';
import { buildFauna, setFaunaTime } from './Fauna.js';

let decorGroup = null;
let ambient = null;       // { mesh, data, cfg }
let aurora = null;        // ShaderMaterial
let rays = null;          // { mesh, base }
let lanternMat = null;
let tod = { night: 0, sun: 1 }; // hora actual (la fija DayNightCycle)

const NO_SHADOW = new Set(['hierba', 'hierbaAlta', 'flor', 'helecho', 'seta', 'junco']); // demasiado pequeños para proyectar sombra

// ── Utilidades de colocación ────────────────────────────────────
function borderPoint(dMin, dMax) {
  const half = GRID / 2, ring = state.ring || 0;   // en las maravillas el recinto ocupa los primeros metros: el decorado va más afuera
  let p;
  for (let i = 0; i < 8; i++) {
    const side = Math.floor(Math.random() * 4);
    const along = (Math.random() * 2 - 1) * (half + ring + dMax), d = half + ring + dMin + Math.random() * (dMax - dMin);
    p = side === 0 ? [along, -d] : side === 1 ? [along, d] : side === 2 ? [-d, along] : [d, along];
    if (!inSurround(p[0], p[1])) break;
  }
  return p;
}

function addInstanced(geo, mat, placements, { cast = true, receive = true } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, placements.length);
  placements.forEach((p, i) => {
    _dummy.position.set(p.x, p.y || 0, p.z);
    _dummy.rotation.set(0, p.ry || 0, 0);
    _dummy.scale.set(p.sx ?? p.s ?? 1, p.sy ?? p.s ?? 1, p.sz ?? p.s ?? 1);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  decorGroup.add(mesh);
  return mesh;
}

function scatter(v, mat) {
  const pl = [], [dMin, dMax] = v.d, [sMin, sMax] = v.s;
  const count = Math.round(v.count * Math.min(3.2, Math.max(1, GRID / 15)));
  for (let i = 0; i < count; i++) {
    const [x, z] = borderPoint(dMin, dMax);
    pl.push({ x, z, y: v.y || 0, ry: Math.random() * Math.PI * 2, s: sMin + Math.random() * (sMax - sMin) });
  }
  const shadow = !NO_SHADOW.has(v.kind);
  return { mesh: addInstanced(FLORA[v.kind](v.c), mat, pl, { cast: shadow, receive: true }), pl };
}

// ── Efectos especiales ──────────────────────────────────────────
function makeRayTexture() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,240,190,0.9)'); gr.addColorStop(1, 'rgba(255,240,190,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 128);
  const gx = g.createLinearGradient(0, 0, 32, 0);
  gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, 32, 128);
  return new THREE.CanvasTexture(c);
}

function addGodRays(sunDir) {
  const tex = makeRayTexture();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, color: 0xfff1c4 });
  const n = 7, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, n);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(...sunDir).normalize();
  const qBase = new THREE.Quaternion().setFromUnitVectors(up, dir), qRoll = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const [x, z] = borderPoint(-3, 2);
    qRoll.setFromAxisAngle(dir, Math.random() * Math.PI);
    _dummy.quaternion.copy(qRoll).multiply(qBase);
    _dummy.position.set(x, 6, z);
    _dummy.scale.set(1.2 + Math.random() * 1.6, 16, 1);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.frustumCulled = false;
  decorGroup.add(mesh);
  rays = { mesh, base: 0.22 };
}

function addAurora() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStr: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.BackSide,
    blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime, uStr; varying vec2 vUv;
      float hash(float n){ return fract(sin(n) * 43758.5453); }
      float noise(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
      void main(){
        float x = vUv.x * 40.0;
        float n = noise(x * 0.5 + uTime * 0.15) * 0.6 + noise(x * 1.7 - uTime * 0.3) * 0.4;
        float base = 0.3 + 0.25 * n, h = vUv.y;
        float band = smoothstep(base, base + 0.15, h) * (1.0 - smoothstep(base + 0.15, base + 0.55 + 0.2 * n, h));
        float rays = 0.6 + 0.4 * noise(x * 6.0 + uTime * 0.8);
        vec3 col = mix(vec3(0.1, 1.0, 0.55), vec3(0.55, 0.2, 0.95), smoothstep(base, base + 0.6, h));
        float a = band * rays * 0.6 * uStr;
        gl_FragColor = vec4(col, a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(75, 75, 45, 96, 1, true), mat);
  mesh.position.y = 18;
  mesh.frustumCulled = false;
  decorGroup.add(mesh);
  aurora = mat;
}

// ── Partículas ambientales ──────────────────────────────────────
function buildAmbient(cfg) {
  const geo = cfg.shape === 'plane' ? new THREE.PlaneGeometry(1, 0.7) : new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: cfg.opacity ?? 0.8, side: THREE.DoubleSide, toneMapped: !cfg.glow, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, cfg.count);
  const data = [];
  const col = new THREE.Color();
  for (let i = 0; i < cfg.count; i++) {
    data.push({
      x: (Math.random() - 0.5) * cfg.area, y: cfg.y[0] + Math.random() * (cfg.y[1] - cfg.y[0]), z: (Math.random() - 0.5) * cfg.area,
      vy: cfg.vy[0] + Math.random() * (cfg.vy[1] - cfg.vy[0]), phase: Math.random() * 6.28, size: cfg.size * (0.6 + Math.random() * 0.8),
    });
    col.set(cfg.colors[i % cfg.colors.length]);
    mesh.setColorAt(i, col);
  }
  mesh.frustumCulled = false;
  decorGroup.add(mesh);
  ambient = { mesh, data, cfg };
}

/** La hora del día modula aurora, rayos de luz, luciérnagas y linternas. */
export function setDecorTime(v) {
  tod = v; setFaunaTime(v);
  if (aurora) aurora.uniforms.uStr.value = 0.35 + 0.65 * v.night;
  if (lanternMat) lanternMat.emissiveIntensity = 0.8 + 3.2 * v.night;
  if (ambient && ambient.cfg.glow) ambient.mesh.material.opacity = ambient.cfg.opacity * (0.25 + 0.75 * v.night);
}

export function updateAmbient(now, dt) {
  const t = now / 1000;
  if (aurora) aurora.uniforms.uTime.value = t;
  if (rays) rays.mesh.material.opacity = rays.base * tod.sun * (0.75 + 0.25 * Math.sin(t * 0.6));
  if (!ambient) return;
  const { mesh, data, cfg } = ambient, half = cfg.area / 2;
  for (let i = 0; i < data.length; i++) {
    const d = data[i];
    d.y -= d.vy * dt;
    d.x += (Math.sin(t * 0.8 + d.phase) * cfg.sway + (cfg.wind || 0)) * dt;
    d.z += Math.cos(t * 0.6 + d.phase) * cfg.sway * 0.6 * dt;
    if (d.y < cfg.y[0] - 0.5 || d.y > cfg.y[1] + 0.5) d.y = d.vy > 0 ? cfg.y[1] : cfg.y[0];
    if (d.x > half) d.x -= cfg.area; else if (d.x < -half) d.x += cfg.area;
    if (d.z > half) d.z -= cfg.area; else if (d.z < -half) d.z += cfg.area;
    _dummy.position.set(d.x, d.y, d.z);
    const pulse = cfg.glow ? 0.6 + 0.4 * Math.sin(t * 2 + d.phase * 3) : 1;
    if (cfg.shape === 'plane') _dummy.rotation.set(-Math.PI / 2 + Math.sin(t + d.phase) * 0.5, t * 0.6 + d.phase, 0);
    else _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(d.size * pulse);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// ── API: reconstruir todo el decorado de un mapa ────────────────
export function buildMapDecor(map) {
  if (decorGroup) {
    decorGroup.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { Array.isArray(o.material) ? o.material.forEach(disposeMat) : disposeMat(o.material); }
    });
    ctx.scene.remove(decorGroup);
  }
  decorGroup = new THREE.Group();
  ctx.scene.add(decorGroup);
  ambient = null; aurora = null; rays = null; lanternMat = null;

  const veg = detailMat();
  const half = GRID / 2;

  for (const v of map.decor) {
    if (v.kind === 'dune') {
      const pl = [];
      for (let i = 0; i < v.count; i++) {
        const [x, z] = borderPoint(v.d[0], v.d[1]);
        pl.push({ x, y: -0.4, z, ry: Math.random() * 6.28, sx: 6 + Math.random() * 6, sy: 2.5 + Math.random() * 2.5, sz: 3 + Math.random() * 3 });
      }
      addInstanced(FLORA.dune(), stdMat({ vertexColors: true, color: map.terreno, roughness: 0.95 }), pl);
    } else if (v.kind === 'lantern') {
      const pl = [], k = half + 1.1;
      for (const [x, z] of [[-k, -k], [k, -k], [-k, k], [k, k], [0, -k], [0, k], [-k, 0], [k, 0]]) pl.push({ x, z, ry: Math.random() * 6.28, s: 1.15 });
      addInstanced(FLORA.lantern(), veg, pl);
      const glow = lanternMat = new THREE.MeshStandardMaterial({ color: 0x331a00, emissive: 0xffb04a, emissiveIntensity: 3.2 });
      addInstanced(lanternGlowGeo(), glow, pl, { cast: false, receive: false });
    } else {
      const { pl } = scatter(v, veg);
      if (v.kind === 'volcan') { // cráter incandescente (emisivo → lo recoge el bloom)
        const lava = new THREE.MeshStandardMaterial({ color: 0x401000, emissive: 0xff5a14, emissiveIntensity: 3 });
        addInstanced(volcanGlowGeo(), lava, pl, { cast: false, receive: false });
      }
    }
  }

  // Estanque reflectante (barato: solo reflexión del entorno)
  if (map.pond) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40), physMat({ color: map.pond, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, normalMap: waterNormal(), normalScale: new THREE.Vector2(0.4, 0.4) }));
    pond.rotation.x = -Math.PI / 2; pond.scale.set(1.5, 1, 1);
    pond.position.set(-3, 0.01, half + 7.5);
    decorGroup.add(pond);
  }
  // Mar (playa): plano reflectante que ocupa un lado del mapa
  if (map.sea) {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(120, 40), physMat({ color: map.sea, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5, normalMap: waterNormal(), normalScale: new THREE.Vector2(0.5, 0.5) }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.02, half + 7.4 + 20);
    decorGroup.add(sea);
  }
  buildFauna(map.fauna || []);
  if (map.rays) addGodRays(map.sunDir);
  if (map.aurora) addAurora();
  if (map.ambient) buildAmbient(map.ambient);
  setDecorTime(tod);
}
