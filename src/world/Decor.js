// Decorado de los mapas: vegetación/rocas instanciadas, linternas, estanque, rayos de luz,
// aurora boreal y partículas ambientales. Todo en pocos draw calls (InstancedMesh + geometrías fusionadas).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRID } from '../core/State.js';
import { ctx, _dummy } from './Scene.js';
import { stdMat, physMat, disposeMat } from './Materials.js';

let decorGroup = null;
let ambient = null;       // { mesh, data, cfg }
let aurora = null;        // ShaderMaterial
let rays = null;          // { mesh, base }
let lanternMat = null;
let tod = { night: 0, sun: 1 }; // hora actual (la fija DayNightCycle)

// ── Construcción de geometrías con color por vértice ────────────
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

function part(geo, hex, o = {}) {
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0);
  _q.setFromEuler(_e);
  _m.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
  geo.applyMatrix4(_m);
  const c = new THREE.Color(hex), n = geo.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
// Las poliedros (Icosahedron) no tienen índice: se normaliza todo a no indexado antes de fusionar
const merge = parts => mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)), false);

const BUILDERS = {
  pino: () => merge([
    part(new THREE.CylinderGeometry(0.08, 0.12, 0.5, 6), 0x5a3f2a, { y: 0.25 }),
    part(new THREE.ConeGeometry(0.58, 0.9, 7), 0x1f5a34, { y: 0.8 }),
    part(new THREE.ConeGeometry(0.45, 0.8, 7), 0x246b3c, { y: 1.28 }),
    part(new THREE.ConeGeometry(0.3, 0.7, 7), 0x2b7a45, { y: 1.7 }),
  ]),
  pinoNieve: () => merge([
    part(new THREE.CylinderGeometry(0.08, 0.12, 0.5, 6), 0x4a3a30, { y: 0.25 }),
    part(new THREE.ConeGeometry(0.58, 0.9, 7), 0x2f5a52, { y: 0.8 }),
    part(new THREE.ConeGeometry(0.5, 0.35, 7), 0xe8f2f8, { y: 1.0 }),
    part(new THREE.ConeGeometry(0.45, 0.8, 7), 0x356a60, { y: 1.28 }),
    part(new THREE.ConeGeometry(0.38, 0.3, 7), 0xf2f8fc, { y: 1.46 }),
    part(new THREE.ConeGeometry(0.3, 0.7, 7), 0xeef6fa, { y: 1.7 }),
  ]),
  sakura: () => merge([
    part(new THREE.CylinderGeometry(0.07, 0.13, 1.0, 6), 0x4b3428, { y: 0.5, rz: 0.08 }),
    part(new THREE.CylinderGeometry(0.04, 0.06, 0.6, 5), 0x4b3428, { x: 0.25, y: 1.0, rz: -0.9 }),
    part(new THREE.IcosahedronGeometry(0.55, 1), 0xf6a9c4, { y: 1.35 }),
    part(new THREE.IcosahedronGeometry(0.4, 1), 0xffc2d6, { x: 0.45, y: 1.2, z: 0.2 }),
    part(new THREE.IcosahedronGeometry(0.42, 1), 0xf08fb0, { x: -0.35, y: 1.15, z: -0.25 }),
    part(new THREE.IcosahedronGeometry(0.32, 1), 0xffd0e0, { x: 0.05, y: 1.75, z: 0.05 }),
  ]),
  cactus: () => merge([
    part(new THREE.CapsuleGeometry(0.15, 0.9, 4, 8), 0x4f8a45, { y: 0.6 }),
    part(new THREE.CapsuleGeometry(0.075, 0.3, 4, 6), 0x4f8a45, { x: 0.25, y: 0.7, rz: Math.PI / 2 }),
    part(new THREE.CapsuleGeometry(0.075, 0.4, 4, 6), 0x5a9a4e, { x: 0.38, y: 0.95 }),
    part(new THREE.CapsuleGeometry(0.07, 0.25, 4, 6), 0x4f8a45, { x: -0.22, y: 0.9, rz: Math.PI / 2 }),
    part(new THREE.CapsuleGeometry(0.07, 0.3, 4, 6), 0x5a9a4e, { x: -0.33, y: 1.08 }),
  ]),
  rock: () => merge([
    part(new THREE.IcosahedronGeometry(0.5, 0), 0x8a8580, { y: 0.22, sx: 1, sy: 0.65, sz: 0.85 }),
    part(new THREE.IcosahedronGeometry(0.28, 0), 0x75716c, { x: 0.45, y: 0.12, z: 0.1, sy: 0.7 }),
  ]),
  bush: () => merge([
    part(new THREE.IcosahedronGeometry(0.4, 1), 0x2f7a3e, { y: 0.28, sy: 0.75 }),
    part(new THREE.IcosahedronGeometry(0.28, 1), 0x3a8a48, { x: 0.3, y: 0.2, z: 0.1, sy: 0.8 }),
    part(new THREE.IcosahedronGeometry(0.25, 1), 0x2a6e38, { x: -0.25, y: 0.18, z: -0.1, sy: 0.8 }),
  ]),
  dune: () => merge([part(new THREE.SphereGeometry(1, 20, 10), 0xe0b070)]),
  lantern: () => merge([
    part(new THREE.CylinderGeometry(0.15, 0.18, 0.2, 8), 0x8d8a85, { y: 0.1 }),
    part(new THREE.CylinderGeometry(0.07, 0.09, 0.4, 8), 0x9a9792, { y: 0.4 }),
    part(new THREE.BoxGeometry(0.34, 0.08, 0.34), 0x8d8a85, { y: 0.64 }),
    part(new THREE.BoxGeometry(0.34, 0.08, 0.34), 0x8d8a85, { y: 0.9 }),
    part(new THREE.ConeGeometry(0.34, 0.24, 4), 0x7d7a75, { y: 1.06, ry: Math.PI / 4 }),
    part(new THREE.SphereGeometry(0.06, 8, 6), 0x9a9792, { y: 1.22 }),
  ]),
};
const lanternGlow = () => new THREE.BoxGeometry(0.2, 0.18, 0.2).translate(0, 0.77, 0);

// ── Utilidades de colocación ────────────────────────────────────
function borderPoint(dMin, dMax) {
  const half = GRID / 2, side = Math.floor(Math.random() * 4);
  const along = (Math.random() * 2 - 1) * (half + dMax), d = half + dMin + Math.random() * (dMax - dMin);
  return side === 0 ? [along, -d] : side === 1 ? [along, d] : side === 2 ? [-d, along] : [d, along];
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

function scatter(kind, count, [dMin, dMax], [sMin, sMax], mat) {
  const pl = [];
  for (let i = 0; i < count; i++) {
    const [x, z] = borderPoint(dMin, dMax);
    pl.push({ x, z, ry: Math.random() * Math.PI * 2, s: sMin + Math.random() * (sMax - sMin) });
  }
  return addInstanced(BUILDERS[kind](), mat, pl);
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
  tod = v;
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

  const veg = stdMat({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const half = GRID / 2;

  for (const v of map.decor) {
    if (v.kind === 'dune') {
      const pl = [];
      for (let i = 0; i < v.count; i++) {
        const [x, z] = borderPoint(v.d[0], v.d[1]);
        pl.push({ x, y: -0.4, z, ry: Math.random() * 6.28, sx: 6 + Math.random() * 6, sy: 2.5 + Math.random() * 2.5, sz: 3 + Math.random() * 3 });
      }
      addInstanced(BUILDERS.dune(), stdMat({ vertexColors: true, color: map.terreno, roughness: 0.95 }), pl);
    } else if (v.kind === 'lantern') {
      const pl = [], k = half + 1.1;
      for (const [x, z] of [[-k, -k], [k, -k], [-k, k], [k, k], [0, -k], [0, k], [-k, 0], [k, 0]]) pl.push({ x, z, ry: Math.random() * 6.28, s: 1.15 });
      addInstanced(BUILDERS.lantern(), veg, pl);
      const glow = lanternMat = new THREE.MeshStandardMaterial({ color: 0x331a00, emissive: 0xffb04a, emissiveIntensity: 3.2 });
      addInstanced(lanternGlow(), glow, pl, { cast: false, receive: false });
    } else {
      scatter(v.kind, v.count, v.d, v.s, veg);
    }
  }

  // Estanque reflectante (barato: solo reflexión del entorno)
  if (map.pond) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40), physMat({ color: map.pond, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }));
    pond.rotation.x = -Math.PI / 2; pond.scale.set(1.5, 1, 1);
    pond.position.set(-3, 0.01, half + 7.5);
    decorGroup.add(pond);
  }
  if (map.rays) addGodRays(map.sunDir);
  if (map.aurora) addAurora();
  if (map.ambient) buildAmbient(map.ambient);
  setDecorTime(tod);
}
