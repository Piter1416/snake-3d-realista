// Biblioteca de modelos procedurales: flora, fauna y presas. Todo se fusiona en UNA geometría
// con color por vértice (un draw call por modelo/InstancedMesh). Convención: miran hacia +Z y
// los pies están en y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ── Utilidades ──────────────────────────────────────────────────
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Transforma una geometría (escala→rotación YXZ→posición) y le añade color por vértice. */
export function part(geo, hex, o = {}, fn = null) {
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
  geo.applyMatrix4(_m);
  const n = geo.attributes.position.count, arr = new Float32Array(n * 3), pos = geo.attributes.position;
  _c.set(hex);
  const rr = _c.r, gg = _c.g, bb = _c.b;
  for (let i = 0; i < n; i++) {
    if (fn) { _c.set(fn(pos.getX(i), pos.getY(i), pos.getZ(i), hex)); arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
    else { arr[i * 3] = rr; arr[i * 3 + 1] = gg; arr[i * 3 + 2] = bb; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// Las poliedros (Icosahedron) no tienen índice: se normaliza todo a no indexado antes de fusionar
export const merge = parts => mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)), false);

const cyl = (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r = 1, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const cone = (r, h, s = 7) => new THREE.ConeGeometry(r, h, s);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Multiplica el brillo de un color hex. */
export function shade(hex, f) { _c.set(hex); _c.multiplyScalar(f); return _c.getHex(); }

/** Elipsoide con pivote en un extremo (para hojas, frondas y orejas). */
function leafGeo(w, t, l) { const g = sph(1, 8, 6); g.scale(w, t, l); g.translate(0, 0, l); return g; }

// ═══════════════ FLORA ═══════════════
export const FLORA = {
  // Tronco caído con anillos y musgo
  tronco: (c = 0x6a4a32) => merge([
    part(cyl(0.13, 0.15, 1.1, 9), c, { y: 0.13, rz: Math.PI / 2, ry: 0.2 }),
    part(cyl(0.131, 0.151, 0.02, 9), shade(c, 1.35), { x: 0.55, y: 0.13, rz: Math.PI / 2, ry: 0.2 }),
    part(sph(1, 8, 5), 0x4f8a3a, { x: -0.1, y: 0.25, z: 0.03, sx: 0.28, sy: 0.07, sz: 0.1 }),
    part(sph(1, 8, 5), 0x5a9a42, { x: 0.25, y: 0.26, z: -0.02, sx: 0.16, sy: 0.05, sz: 0.08 }),
    part(cyl(0.025, 0.035, 0.3, 5), c, { x: -0.2, y: 0.28, z: 0.05, rz: -0.8 }),
  ]),
  tocon: (c = 0x6a4a32) => merge([
    part(cyl(0.2, 0.26, 0.28, 10), c, { y: 0.14 }),
    part(cyl(0.19, 0.19, 0.02, 10), shade(c, 1.4), { y: 0.285 }),
    part(sph(1, 8, 5), 0x4f8a3a, { x: 0.12, y: 0.06, z: 0.2, sx: 0.12, sy: 0.05, sz: 0.1 }),
    part(sph(1, 6, 5), 0xd8c8a0, { x: -0.22, y: 0.04, z: 0.1, sx: 0.04, sy: 0.05, sz: 0.04 }),
  ]),
  piedras: (c = 0x8a8580) => merge([
    part(ico(0.3, 1), c, { x: 0, y: 0.12, sx: 1.2, sy: 0.65, sz: 1 }),
    part(ico(0.2, 1), shade(c, 1.12), { x: 0.34, y: 0.07, z: 0.12, sx: 1, sy: 0.6, sz: 0.9 }),
    part(ico(0.15, 1), shade(c, 0.9), { x: -0.28, y: 0.05, z: 0.2, sy: 0.6 }),
    part(ico(0.1, 0), shade(c, 1.2), { x: 0.1, y: 0.03, z: -0.32 }),
    part(sph(1, 8, 5), 0x4f8a3a, { x: 0, y: 0.22, sx: 0.2, sy: 0.04, sz: 0.16 }),
  ]),
  pino: () => merge([
    part(cyl(0.08, 0.12, 0.5), 0x5a3f2a, { y: 0.25 }),
    part(cone(0.58, 0.9), 0x1f5a34, { y: 0.8 }),
    part(cone(0.45, 0.8), 0x246b3c, { y: 1.28 }),
    part(cone(0.3, 0.7), 0x2b7a45, { y: 1.7 }),
  ]),
  pinoNieve: () => merge([
    part(cyl(0.08, 0.12, 0.5), 0x4a3a30, { y: 0.25 }),
    part(cone(0.58, 0.9), 0x2f5a52, { y: 0.8 }), part(cone(0.5, 0.35), 0xe8f2f8, { y: 1.0 }),
    part(cone(0.45, 0.8), 0x356a60, { y: 1.28 }), part(cone(0.38, 0.3), 0xf2f8fc, { y: 1.46 }),
    part(cone(0.3, 0.7), 0xeef6fa, { y: 1.7 }),
  ]),
  roble: (c = 0x3d7a34) => merge([
    part(cyl(0.1, 0.17, 0.95), 0x5b4130, { y: 0.47 }),
    part(cyl(0.05, 0.08, 0.5), 0x5b4130, { x: 0.22, y: 1.05, rz: -0.9 }),
    part(ico(0.65), c, { y: 1.35 }),
    part(ico(0.5), shade(c, 1.15), { x: 0.5, y: 1.15, z: 0.2 }),
    part(ico(0.5), shade(c, 0.85), { x: -0.42, y: 1.1, z: -0.25 }),
    part(ico(0.4), shade(c, 1.1), { x: 0.05, y: 1.8, z: 0.05 }),
  ]),
  palmera: (c = 0x3f8f3a) => {
    const ps = [];
    for (let i = 0; i < 6; i++) ps.push(part(cyl(0.07 - i * 0.004, 0.09 - i * 0.004, 0.36), 0x8a6a45, { x: i * i * 0.012, y: 0.18 + i * 0.34, rz: -i * 0.035 }));
    const topX = 25 * 0.012, topY = 0.18 + 5 * 0.34 + 0.2;
    for (let i = 0; i < 9; i++) {
      const g = leafGeo(0.11, 0.012, 0.62);
      ps.push(part(g, i % 2 ? shade(c, 0.85) : c, { x: topX, y: topY, ry: (i / 9) * Math.PI * 2, rx: 0.5 + (i % 3) * 0.12 }));
    }
    ps.push(part(sph(0.07), 0x6a4a2a, { x: topX - 0.04, y: topY - 0.08 }), part(sph(0.07), 0x6a4a2a, { x: topX + 0.04, y: topY - 0.1, z: 0.04 }));
    return merge(ps);
  },
  acacia: (c = 0x7a8a3a) => merge([
    part(cyl(0.05, 0.1, 1.1), 0x5a4330, { x: 0.05, y: 0.55, rz: -0.08 }),
    part(cyl(0.03, 0.05, 0.5), 0x5a4330, { x: 0.3, y: 1.15, rz: -0.9 }),
    part(sph(1, 12, 6), c, { y: 1.45, sx: 1.05, sy: 0.17, sz: 1.0 }),
    part(sph(1, 10, 5), shade(c, 1.12), { x: 0.5, y: 1.3, z: 0.2, sx: 0.55, sy: 0.12, sz: 0.5 }),
  ]),
  arbolMuerto: (c = 0x4a3a2c) => merge([
    part(cyl(0.06, 0.13, 0.7, 5), c, { y: 0.35, rz: 0.06 }),
    part(cyl(0.04, 0.07, 0.6, 5), c, { x: 0.05, y: 0.85, rz: -0.15, rx: 0.1 }),
    part(cyl(0.02, 0.04, 0.5, 4), c, { x: 0.25, y: 1.0, rz: -1.0 }),
    part(cyl(0.02, 0.04, 0.45, 4), c, { x: -0.2, y: 0.95, rz: 1.0, ry: 0.5 }),
    part(cyl(0.015, 0.03, 0.35, 4), c, { x: 0.1, y: 1.3, rz: -0.5, rx: 0.6 }),
  ]),
  junco: (c = 0x6f8f3a) => {
    const ps = [];
    for (let i = 0; i < 8; i++) {
      const h = 0.7 + (i % 4) * 0.18, a = (i / 8) * 6.28;
      ps.push(part(cone(0.025, h, 4), shade(c, 0.85 + (i % 3) * 0.12), { x: Math.cos(a) * 0.08, y: h / 2, z: Math.sin(a) * 0.08, rz: Math.cos(a) * 0.12, rx: Math.sin(a) * 0.12 }));
    }
    ps.push(part(cyl(0.035, 0.035, 0.22, 6), 0x5a3a22, { x: 0.02, y: 1.0 }), part(cyl(0.035, 0.035, 0.2, 6), 0x5a3a22, { x: -0.07, y: 0.88, z: 0.05 }));
    return merge(ps);
  },
  helecho: (c = 0x3f8f45) => {
    const ps = [];
    for (let i = 0; i < 8; i++) ps.push(part(leafGeo(0.07, 0.01, 0.42), shade(c, 0.85 + (i % 3) * 0.12), { ry: (i / 8) * 6.28, rx: 0.65 + (i % 2) * 0.2 }));
    return merge(ps);
  },
  seta: () => {
    const ps = [];
    for (const [x, z, s] of [[0, 0, 1], [0.18, 0.1, 0.65], [-0.12, 0.16, 0.5]]) {
      ps.push(part(cyl(0.035 * s, 0.05 * s, 0.22 * s), 0xeadfc8, { x, y: 0.11 * s, z }));
      ps.push(part(new THREE.SphereGeometry(0.12 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xc4332b, { x, y: 0.2 * s, z }));
      for (let k = 0; k < 4; k++) ps.push(part(sph(0.018 * s, 5, 4), 0xffffff, { x: x + Math.cos(k * 1.6) * 0.06 * s, y: 0.28 * s, z: z + Math.sin(k * 1.6) * 0.06 * s }));
    }
    return merge(ps);
  },
  flor: (c = 0xf5e56a) => {
    const ps = [];
    for (const [x, z, h] of [[0, 0, 0.3], [0.12, 0.06, 0.22], [-0.1, 0.1, 0.26], [0.04, -0.12, 0.2]]) {
      ps.push(part(cyl(0.008, 0.01, h, 4), 0x3d7a34, { x, y: h / 2, z }));
      ps.push(part(sph(0.05, 6, 5), c, { x, y: h + 0.02, z, sy: 0.6 }));
      ps.push(part(sph(0.02, 5, 4), 0xf2b020, { x, y: h + 0.05, z }));
    }
    return merge(ps);
  },
  hierba: (c = 0x6aa04a) => {
    const ps = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28, h = 0.28 + (i % 3) * 0.1;
      ps.push(part(cone(0.02, h, 3), shade(c, 0.85 + (i % 4) * 0.1), { x: Math.cos(a) * 0.07, y: h / 2, z: Math.sin(a) * 0.07, rz: Math.cos(a) * 0.25, rx: Math.sin(a) * 0.25 }));
    }
    return merge(ps);
  },
  hierbaAlta: (c = 0xc9b25a) => {
    const ps = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28, h = 0.55 + (i % 4) * 0.14;
      ps.push(part(cone(0.022, h, 3), shade(c, 0.8 + (i % 4) * 0.12), { x: Math.cos(a) * 0.09, y: h / 2, z: Math.sin(a) * 0.09, rz: Math.cos(a) * 0.2, rx: Math.sin(a) * 0.2 }));
    }
    return merge(ps);
  },
  bambu: (c = 0x8fbf5a) => {
    const ps = [];
    for (const [x, z, h] of [[0, 0, 1.9], [0.14, 0.05, 1.6], [-0.1, 0.12, 2.1]]) {
      ps.push(part(cyl(0.035, 0.04, h, 6), c, { x, y: h / 2, z }));
      for (let k = 1; k < 6; k++) ps.push(part(cyl(0.042, 0.042, 0.02, 6), shade(c, 0.7), { x, y: (h / 6) * k, z }));
      ps.push(part(leafGeo(0.04, 0.008, 0.25), shade(c, 1.1), { x, y: h - 0.1, z, ry: x * 9, rx: 0.9 }));
    }
    return merge(ps);
  },
  roca: (c = 0x8a8580) => merge([
    part(ico(0.5, 0), c, { y: 0.22, sx: 1, sy: 0.65, sz: 0.85 }),
    part(ico(0.28, 0), shade(c, 0.85), { x: 0.45, y: 0.12, z: 0.1, sy: 0.7 }),
  ]),
  volcanica: (c = 0x2a2626) => merge([
    part(cone(0.35, 1.0, 5), c, { y: 0.5, rz: 0.08 }),
    part(cone(0.25, 0.7, 5), shade(c, 1.2), { x: 0.35, y: 0.35, rz: -0.15 }),
    part(cone(0.22, 0.55, 5), shade(c, 0.9), { x: -0.3, y: 0.28, z: 0.1, rz: 0.2 }),
    part(cone(0.05, 0.2, 4), 0xff6a1a, { y: 1.0 }),
  ]),
  arbusto: (c = 0x2f7a3e) => merge([
    part(ico(0.4), c, { y: 0.28, sy: 0.75 }),
    part(ico(0.28), shade(c, 1.15), { x: 0.3, y: 0.2, z: 0.1, sy: 0.8 }),
    part(ico(0.25), shade(c, 0.85), { x: -0.25, y: 0.18, z: -0.1, sy: 0.8 }),
  ]),
  cactus: (c = 0x4f8a45) => merge([
    part(new THREE.CapsuleGeometry(0.15, 0.9, 4, 8), c, { y: 0.6 }),
    part(new THREE.CapsuleGeometry(0.075, 0.3, 4, 6), c, { x: 0.25, y: 0.7, rz: Math.PI / 2 }),
    part(new THREE.CapsuleGeometry(0.075, 0.4, 4, 6), shade(c, 1.1), { x: 0.38, y: 0.95 }),
    part(new THREE.CapsuleGeometry(0.07, 0.25, 4, 6), c, { x: -0.22, y: 0.9, rz: Math.PI / 2 }),
    part(new THREE.CapsuleGeometry(0.07, 0.3, 4, 6), shade(c, 1.1), { x: -0.33, y: 1.08 }),
  ]),
  sakura: (c = 0xf6a9c4) => merge([
    part(cyl(0.07, 0.13, 1.0), 0x4b3428, { y: 0.5, rz: 0.08 }),
    part(cyl(0.04, 0.06, 0.6, 5), 0x4b3428, { x: 0.25, y: 1.0, rz: -0.9 }),
    part(ico(0.55), c, { y: 1.35 }), part(ico(0.4), shade(c, 1.12), { x: 0.45, y: 1.2, z: 0.2 }),
    part(ico(0.42), shade(c, 0.92), { x: -0.35, y: 1.15, z: -0.25 }), part(ico(0.32), shade(c, 1.15), { x: 0.05, y: 1.75, z: 0.05 }),
  ]),
  dune: (c = 0xe0b070) => merge([part(sph(1, 20, 10), c)]),
  montana: (c = 0x6a7a8a) => merge([
    part(cone(1, 1.7, 7), c, { y: 0.85 }),
    part(cone(0.42, 0.7, 7), 0xf4f8fc, { y: 1.45 }),
  ]),
  volcan: () => merge([part(cone(1, 1.1, 14), 0x2d2623, { y: 0.55 }, (x, y, z, h) => (y > 0.9 ? 0x1a1513 : h))]),
  // ── Monumentos de las Maravillas del Mundo (grandes, miran hacia +Z) ──
  m_muralla: () => {
    const c = 0xb5a58a, ps = [part(box(18, 1.7, 1.5), c, { y: 0.85 })];
    for (let i = 0; i < 13; i++) ps.push(part(box(0.8, 0.55, 1.6), shade(c, 1.1), { x: -7.2 + i * 1.2, y: 1.97 }));
    for (const x of [-6.5, 0, 6.5]) { ps.push(part(box(2.6, 3.4, 2.6), shade(c, 0.95), { x, y: 1.7 })); ps.push(part(box(3.0, 0.5, 3.0), shade(c, 1.1), { x, y: 3.65 })); ps.push(part(box(1.0, 0.9, 0.2), 0x2a2018, { x, y: 2.3, z: 1.32 })); }
    ps.push(part(box(8, 1.5, 1.5), c, { x: 13, y: 2.6, rz: 0.22 })); ps.push(part(box(8, 1.5, 1.5), c, { x: -13, y: 2.6, rz: -0.22 }));
    return merge(ps);
  },
  m_petra: () => {
    const rock = 0xc07a50, st = 0xe0b090, ps = [part(box(15, 11, 5), rock, { y: 5.5 }), part(box(17, 2, 6), shade(rock, 0.85), { y: 1 })];
    for (let i = 0; i < 6; i++) ps.push(part(cyl(0.45, 0.5, 5, 10), st, { x: -3.75 + i * 1.5, y: 3.4, z: 2.7 }));
    ps.push(part(box(9, 1, 1.4), st, { y: 6.4, z: 2.7 })); ps.push(part(cone(5, 1.6, 4), st, { y: 7.6, z: 2.7, ry: Math.PI / 4, sz: 0.28 }));
    ps.push(part(box(2.4, 3.6, 0.3), 0x3a2418, { y: 2.2, z: 2.6 }));
    ps.push(part(cyl(1.7, 1.7, 2.8, 14), st, { y: 8.4, z: 2.4 })); ps.push(part(cone(1.9, 1.4, 14), shade(st, 0.9), { y: 10.5, z: 2.4 }));
    return merge(ps);
  },
  m_cristo: () => {
    const w = 0xeceeea;
    return merge([
      part(cone(8, 6, 10), 0x4f9a50, { y: 3 }), part(box(2.6, 2.4, 2.6), shade(w, 0.92), { y: 6.9 }),
      part(cyl(0.65, 1.0, 3.6, 10), w, { y: 9.9 }), part(box(6.4, 0.55, 0.7), w, { y: 11.2 }),
      part(cyl(0.3, 0.3, 1.2, 8), w, { x: 3.2, y: 11.0, rz: Math.PI / 2 }), part(sph(0.55, 12, 10), w, { y: 12.1 }),
    ]);
  },
  m_machu: () => {
    const ps = [part(cone(4.5, 14, 7), 0x5f7a52, { x: 9, y: 7, z: -5 }), part(cone(1.6, 3, 7), 0x6a7a62, { x: 9, y: 15, z: -5 })];
    for (let i = 0; i < 5; i++) ps.push(part(box(15 - i * 2.2, 1.0, 9 - i * 1.3), i % 2 ? 0x8a8a78 : 0x7a9a5a, { y: 0.5 + i, x: -1, z: -i * 0.2 }));
    for (const [x, z] of [[-3, 0.5], [0.5, 0.8], [-1.2, -0.6]]) { ps.push(part(box(1.6, 1.1, 1.4), 0xa09a86, { x, y: 5.55, z })); ps.push(part(cone(1.3, 0.8, 4), 0xc8b878, { x, y: 6.5, z, ry: Math.PI / 4 })); }
    return merge(ps);
  },
  m_chichen: () => {
    const ps = [];
    for (let i = 0; i < 9; i++) { const w = 13 - i * 1.2; ps.push(part(box(w, 1.0, w), i % 2 ? 0xb8b098 : 0xa8a088, { y: 0.5 + i })); ps.push(part(box(2.4, 1.02, w + 0.5), 0xd2cab0, { y: 0.5 + i })); }
    ps.push(part(box(3.4, 2.2, 3.4), 0xb8b098, { y: 10.1 })); ps.push(part(box(3.9, 0.4, 3.9), 0x9a927a, { y: 11.4 })); ps.push(part(box(1.1, 1.3, 0.2), 0x2a2218, { y: 10.0, z: 1.75 }));
    return merge(ps);
  },
  m_coliseo: () => {
    const c = 0xd8c8a0, ps = [], R = 7.5;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R, ry = a;
      for (let t = 0; t < 3; t++) {
        if (t === 2 && i > 14 && i < 20) continue;               // parte derruida
        const h = 2.6, y = 1.3 + t * 2.7;
        ps.push(part(box(2.1, h, 0.9), shade(c, 1 - t * 0.05), { x, y, z, ry }));
        ps.push(part(box(0.9, 1.5, 0.2), 0x3a3025, { x: Math.sin(a) * (R + 0.5), y: y - 0.2, z: Math.cos(a) * (R + 0.5), ry }));
      }
      if (!(i > 13 && i < 21)) ps.push(part(box(2.1, 1.5, 0.9), shade(c, 0.9), { x, y: 9.4, z, ry }));
    }
    return merge(ps);
  },
  m_taj: () => {
    const w = 0xf4f0e8, ps = [part(box(15, 1.2, 15), shade(w, 0.96), { y: 0.6 }), part(box(6.4, 5.2, 6.4), w, { y: 3.8 })];
    const dome = sph(2.7, 20, 14); ps.push(part(dome, w, { y: 8.2, sy: 1.2 })); ps.push(part(cone(0.18, 1.4, 6), 0xe0b84a, { y: 11.6 }));
    for (const [x, z] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) { ps.push(part(sph(0.85, 12, 9), w, { x, y: 6.9, z, sy: 1.15 })); }
    ps.push(part(box(2.2, 3.6, 0.2), 0xb8b0a0, { y: 3.4, z: 3.25 }));
    for (const [x, z] of [[-6.4, -6.4], [6.4, -6.4], [-6.4, 6.4], [6.4, 6.4]]) { ps.push(part(cyl(0.5, 0.62, 9.5, 12), w, { x, y: 5.95, z })); ps.push(part(sph(0.7, 10, 8), w, { x, y: 10.9, z, sy: 0.8 })); ps.push(part(cone(0.1, 0.9, 6), 0xe0b84a, { x, y: 11.8, z })); }
    return merge(ps);
  },
  m_giza: () => merge([
    part(cone(8.2, 10.4, 4), 0xd8b878, { y: 5.2, ry: Math.PI / 4 }), part(cone(1.1, 1.4, 4), 0xe8d298, { y: 9.9, ry: Math.PI / 4 }),
    part(cone(6.1, 7.6, 4), 0xcfa868, { x: 10.5, y: 3.8, z: -1.5, ry: Math.PI / 4 }), part(cone(3.8, 4.8, 4), 0xc99f60, { x: -10.5, y: 2.4, z: 1, ry: Math.PI / 4 }),
  ]),
  lantern: () => merge([
    part(cyl(0.15, 0.18, 0.2, 8), 0x8d8a85, { y: 0.1 }), part(cyl(0.07, 0.09, 0.4, 8), 0x9a9792, { y: 0.4 }),
    part(box(0.34, 0.08, 0.34), 0x8d8a85, { y: 0.64 }), part(box(0.34, 0.08, 0.34), 0x8d8a85, { y: 0.9 }),
    part(cone(0.34, 0.24, 4), 0x7d7a75, { y: 1.06, ry: Math.PI / 4 }), part(sph(0.06, 8, 6), 0x9a9792, { y: 1.22 }),
  ]),
};
export const volcanGlowGeo = () => cyl(0.2, 0.26, 0.05, 14).translate(0, 1.04, 0);
export const lanternGlowGeo = () => box(0.2, 0.18, 0.2).translate(0, 0.77, 0);

// ═══════════════ FAUNA: CUADRÚPEDOS ═══════════════
const hash3 = (x, y, z) => Math.abs(Math.floor(x * 9) * 73856093 ^ Math.floor(y * 9) * 19349663 ^ Math.floor(z * 9) * 83492791);

/**
 * Cuadrúpedo parametrizable (ciervo, cebra, jirafa, camello, cabra, zorro, reno...).
 * Unidades en metros aproximados; se escala al instanciar.
 */
export function quadruped(o = {}) {
  const { body = 0x8b5a2b, belly = null, legLen = 0.5, bw = 0.17, bh = 0.2, bl = 0.42, legR = 0.035, neckLen = 0.3, neckAng = 0.9,
    headR = 0.09, snout = 1.4, ears = 'round', horns = null, hornC = 0x6b5a45, pattern = null, humps = 0, tail = 0.14, tailR = 0.025, legC = null, dark = 0x1a1410 } = o;
  const fn = pattern === 'stripes' ? (x, y, z, h) => (Math.sin(z * 55 + y * 6) > 0 ? 0x161616 : 0xf1efe8)
    : pattern === 'spots' ? (x, y, z, h) => (hash3(x, y, z) % 3 === 0 ? shade(h, 0.45) : h) : null;
  const ps = [], by = legLen + bh * 0.9, lc = legC ?? body;
  ps.push(part(sph(1, 14, 10), body, { y: by, sx: bw, sy: bh, sz: bl }, fn));
  if (belly) ps.push(part(sph(1, 10, 8), belly, { y: by - bh * 0.35, sx: bw * 0.92, sy: bh * 0.6, sz: bl * 0.9 }));
  for (let i = 0; i < humps; i++) ps.push(part(sph(1, 10, 8), shade(body, 1.05), { y: by + bh * 0.85, z: (i - (humps - 1) / 2) * bl * 0.7, sx: bw * 0.7, sy: bh * 0.75, sz: bl * 0.38 }));
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    ps.push(part(cyl(legR * 0.75, legR, legLen, 6), lc, { x: sx * bw * 0.62, y: legLen / 2, z: sz * bl * 0.62 }, fn));
    ps.push(part(cyl(legR * 1.0, legR * 1.0, 0.03, 6), dark, { x: sx * bw * 0.62, y: 0.015, z: sz * bl * 0.62 }));
  }
  // cuello y cabeza
  const nb = { y: by + bh * 0.5, z: bl * 0.78 };
  const ny = Math.cos(neckAng), nz = Math.sin(neckAng);
  ps.push(part(cyl(headR * 0.75, headR * 1.15, neckLen, 7), body, { y: nb.y + ny * neckLen / 2, z: nb.z + nz * neckLen / 2, rx: neckAng }, fn));
  const hc = { y: nb.y + ny * neckLen + 0.01, z: nb.z + nz * neckLen + headR * 0.5 };
  ps.push(part(sph(1, 10, 8), body, { y: hc.y, z: hc.z, sx: headR * 0.85, sy: headR * 0.85, sz: headR * snout }, fn));
  ps.push(part(sph(1, 8, 6), belly ?? shade(body, 0.8), { y: hc.y - headR * 0.15, z: hc.z + headR * snout * 0.7, sx: headR * 0.6, sy: headR * 0.55, sz: headR * 0.6 }));
  ps.push(part(sph(1, 5, 4), dark, { y: hc.y - headR * 0.1, z: hc.z + headR * snout * 1.1, sx: headR * 0.2, sy: headR * 0.2, sz: headR * 0.2 }));
  for (const sx of [-1, 1]) {
    ps.push(part(sph(1, 6, 5), dark, { x: sx * headR * 0.72, y: hc.y + headR * 0.2, z: hc.z + headR * 0.3, sx: headR * 0.13, sy: headR * 0.13, sz: headR * 0.13 }));
    if (ears !== 'none') ps.push(part(leafGeo(headR * 0.25, headR * 0.08, headR * (ears === 'long' ? 1.1 : 0.55)), body,
      { x: sx * headR * 0.55, y: hc.y + headR * 0.55, z: hc.z - headR * 0.2, rx: -1.0, rz: sx * 0.7 }));
    if (horns === 'antlers') {
      ps.push(part(cyl(0.012, 0.018, headR * 3.2, 4), hornC, { x: sx * headR * 0.5, y: hc.y + headR * 1.9, z: hc.z - headR * 0.8, rx: -0.4, rz: sx * 0.35 }));
      for (let k = 0; k < 3; k++) ps.push(part(cyl(0.008, 0.012, headR * 1.3, 4), hornC, { x: sx * headR * (0.9 + k * 0.12), y: hc.y + headR * (1.6 + k * 0.7), z: hc.z - headR * (0.2 + k * 0.5), rx: 0.5, rz: sx * 0.6 }));
    } else if (horns === 'curved') {
      ps.push(part(cone(headR * 0.22, headR * 2.4, 5), hornC, { x: sx * headR * 0.45, y: hc.y + headR * 1.4, z: hc.z - headR * 0.9, rx: -0.9, rz: sx * 0.2 }));
    } else if (horns === 'ossicones') {
      ps.push(part(cyl(0.012, 0.016, headR * 1.2, 5), body, { x: sx * headR * 0.3, y: hc.y + headR * 1.2, z: hc.z - headR * 0.3 }));
      ps.push(part(sph(1, 5, 4), dark, { x: sx * headR * 0.3, y: hc.y + headR * 1.85, z: hc.z - headR * 0.3, sx: 0.016, sy: 0.016, sz: 0.016 }));
    }
  }
  ps.push(part(cone(tailR, tail, 6), shade(body, 0.85), { y: by + bh * 0.25, z: -bl * 0.95, rx: -2.6 }));
  return merge(ps);
}

// ═══════════════ AVES ═══════════════
/** Ala elíptica plana; sx = +1 izquierda, -1 derecha. El origen está en el hombro. */
function wingGeo(sx, span, chord, c) { return part(sph(1, 10, 5), c, { x: sx * span / 2, sx: span / 2, sy: 0.004, sz: chord / 2 }); }

/** Devuelve { body, wingL, wingR, shoulder } para InstancedMesh con alas animadas. */
export function bird(o = {}) {
  const { body = 0x6b4a2f, wing = 0x4a321f, belly = 0xcfc0a8, beak = 0xe0a030, tailLen = 0.12, neck = 0, legs = 0, span = 0.2, chord = 0.07, head = null } = o;
  const ps = [];
  ps.push(part(sph(1, 10, 8), body, { sx: 0.045, sy: 0.045, sz: 0.09 }));
  ps.push(part(sph(1, 8, 6), belly, { y: -0.015, sx: 0.04, sy: 0.03, sz: 0.075 }));
  ps.push(part(sph(1, 8, 6), head ?? body, { y: 0.03 + neck * 0.4, z: 0.085 + neck, sx: 0.032, sy: 0.032, sz: 0.036 }));
  if (neck) ps.push(part(cyl(0.012, 0.018, neck * 1.1, 5), body, { y: 0.015 + neck * 0.2, z: 0.08 + neck * 0.5, rx: 1.0 }));
  ps.push(part(cone(0.012, 0.05 + neck * 0.15, 5), beak, { y: 0.028 + neck * 0.4, z: 0.12 + neck + 0.02, rx: Math.PI / 2 }));
  ps.push(part(box(0.05, 0.008, tailLen), shade(wing, 0.9), { y: 0.005, z: -0.09 - tailLen / 2 }));
  if (legs) for (const sx of [-1, 1]) ps.push(part(cyl(0.004, 0.004, legs, 3), 0x4a3a2a, { x: sx * 0.015, y: -0.03 - legs / 2, z: -0.06 - legs * 0.35, rx: 0.9 }));
  return { body: merge(ps), wingL: wingGeo(1, span, chord, wing), wingR: wingGeo(-1, span, chord, wing), shoulder: [0.035, 0.015, 0.01] };
}

// ═══════════════ CRIATURAS PEQUEÑAS (fauna saltadora y presas) ═══════════════
const eye = (x, y, z, r = 0.012, c = 0x0a0a0a) => part(sph(r, 6, 5), c, { x, y, z });

export function rabbit(c = 0x9a8268) {
  const ps = [];
  ps.push(part(sph(1, 10, 8), c, { y: 0.1, z: -0.02, sx: 0.085, sy: 0.085, sz: 0.13 }));
  ps.push(part(sph(1, 8, 6), shade(c, 1.1), { y: 0.075, z: -0.07, sx: 0.09, sy: 0.07, sz: 0.09 }));
  ps.push(part(sph(1, 8, 6), c, { y: 0.15, z: 0.12, sx: 0.055, sy: 0.055, sz: 0.07 }));
  ps.push(part(sph(1, 6, 5), 0xf0e6dc, { y: 0.135, z: 0.18, sx: 0.025, sy: 0.02, sz: 0.025 }));
  for (const sx of [-1, 1]) {
    ps.push(part(leafGeo(0.02, 0.006, 0.07), c, { x: sx * 0.028, y: 0.18, z: 0.07, rx: -1.65, rz: sx * 0.12 }));
    ps.push(eye(sx * 0.04, 0.165, 0.15));
    ps.push(part(sph(1, 6, 5), shade(c, 0.9), { x: sx * 0.07, y: 0.03, z: -0.05, sx: 0.03, sy: 0.03, sz: 0.08 }));
    ps.push(part(sph(1, 6, 5), shade(c, 0.9), { x: sx * 0.035, y: 0.02, z: 0.07, sx: 0.015, sy: 0.02, sz: 0.04 }));
  }
  ps.push(part(sph(1, 6, 5), 0xfaf5ee, { y: 0.11, z: -0.15, sx: 0.035, sy: 0.035, sz: 0.035 }));
  return merge(ps);
}

export function frog(c = 0x4f9a3a) {
  const ps = [];
  ps.push(part(sph(1, 10, 8), c, { y: 0.06, sx: 0.085, sy: 0.055, sz: 0.1 }));
  ps.push(part(sph(1, 8, 6), 0xe8e0a0, { y: 0.04, z: 0.02, sx: 0.07, sy: 0.04, sz: 0.085 }));
  ps.push(part(sph(1, 8, 6), c, { y: 0.075, z: 0.085, sx: 0.07, sy: 0.04, sz: 0.05 }));
  for (const sx of [-1, 1]) {
    ps.push(part(sph(1, 7, 6), 0xd8d070, { x: sx * 0.04, y: 0.115, z: 0.085, sx: 0.025, sy: 0.025, sz: 0.025 }));
    ps.push(eye(sx * 0.04, 0.118, 0.1, 0.013));
    ps.push(part(sph(1, 7, 6), shade(c, 0.85), { x: sx * 0.085, y: 0.04, z: -0.04, sx: 0.03, sy: 0.04, sz: 0.07 }));
    ps.push(part(sph(1, 6, 5), shade(c, 0.9), { x: sx * 0.05, y: 0.015, z: 0.1, sx: 0.015, sy: 0.015, sz: 0.04 }));
  }
  return merge(ps);
}

export function mouse(c = 0x8a8077) {
  const ps = [];
  ps.push(part(sph(1, 10, 8), c, { y: 0.05, sx: 0.05, sy: 0.045, sz: 0.09 }));
  ps.push(part(sph(1, 8, 6), 0xd8cfc4, { y: 0.035, sx: 0.04, sy: 0.03, sz: 0.075 }));
  ps.push(part(cone(0.03, 0.07, 6), c, { y: 0.055, z: 0.1, rx: Math.PI / 2 }));
  ps.push(part(sph(1, 5, 4), 0xe89aa0, { y: 0.055, z: 0.14, sx: 0.011, sy: 0.011, sz: 0.011 }));
  for (const sx of [-1, 1]) {
    ps.push(part(sph(1, 7, 6), 0xe8b0b0, { x: sx * 0.03, y: 0.085, z: 0.06, sx: 0.022, sy: 0.026, sz: 0.008 }));
    ps.push(eye(sx * 0.02, 0.07, 0.115, 0.008));
  }
  ps.push(part(cyl(0.004, 0.009, 0.16, 4), 0xd9a8a0, { y: 0.04, z: -0.17, rx: 1.45 }));
  return merge(ps);
}

export function lizard(c = 0x7a8a3a) {
  const ps = [];
  ps.push(part(sph(1, 10, 6), c, { y: 0.035, sx: 0.04, sy: 0.025, sz: 0.1 }));
  ps.push(part(sph(1, 8, 6), shade(c, 1.2), { y: 0.04, z: 0.1, sx: 0.028, sy: 0.02, sz: 0.045 }));
  ps.push(part(cone(0.03, 0.22, 6), shade(c, 0.9), { y: 0.03, z: -0.2, rx: -Math.PI / 2 }));
  for (const sx of [-1, 1]) {
    ps.push(eye(sx * 0.02, 0.055, 0.12, 0.008));
    for (const z of [0.06, -0.06]) ps.push(part(cyl(0.006, 0.008, 0.05, 4), shade(c, 0.85), { x: sx * 0.055, y: 0.015, z, rz: sx * 1.1 }));
  }
  for (let i = 0; i < 6; i++) ps.push(part(sph(1, 4, 3), shade(c, 0.6), { y: 0.058, z: 0.06 - i * 0.035, sx: 0.012, sy: 0.006, sz: 0.012 }));
  return merge(ps);
}

export function crab(c = 0xd2452e) {
  const ps = [];
  ps.push(part(sph(1, 10, 8), c, { y: 0.045, sx: 0.09, sy: 0.035, sz: 0.065 }));
  for (const sx of [-1, 1]) {
    ps.push(part(cyl(0.008, 0.012, 0.06, 4), c, { x: sx * 0.05, y: 0.06, z: 0.07, rz: sx * 0.2 }));
    ps.push(part(sph(1, 6, 5), 0x111111, { x: sx * 0.055, y: 0.095, z: 0.075, sx: 0.011, sy: 0.011, sz: 0.011 }));
    ps.push(part(cyl(0.01, 0.014, 0.08, 4), c, { x: sx * 0.1, y: 0.05, z: 0.07, rz: sx * 1.2, rx: 0.4 }));
    ps.push(part(sph(1, 8, 6), shade(c, 1.1), { x: sx * 0.14, y: 0.06, z: 0.12, sx: 0.04, sy: 0.018, sz: 0.05 }));
    for (let k = 0; k < 3; k++) ps.push(part(cyl(0.005, 0.007, 0.08, 4), shade(c, 0.85), { x: sx * 0.09, y: 0.02, z: -0.03 + k * 0.035 - 0.02, rz: sx * 1.0 }));
  }
  return merge(ps);
}

export function chicken(c = 0xf0ece4, comb = 0xd22a2a) {
  const ps = [];
  ps.push(part(sph(1, 12, 9), c, { y: 0.17, z: -0.01, sx: 0.1, sy: 0.1, sz: 0.14 }));
  ps.push(part(sph(1, 8, 6), shade(c, 0.93), { x: 0.1, y: 0.19, z: -0.02, sx: 0.025, sy: 0.07, sz: 0.1 }));
  ps.push(part(sph(1, 8, 6), shade(c, 0.93), { x: -0.1, y: 0.19, z: -0.02, sx: 0.025, sy: 0.07, sz: 0.1 }));
  ps.push(part(cyl(0.03, 0.045, 0.12, 6), c, { y: 0.27, z: 0.09, rx: 0.4 }));
  ps.push(part(sph(1, 9, 7), c, { y: 0.34, z: 0.12, sx: 0.04, sy: 0.045, sz: 0.045 }));
  ps.push(part(cone(0.014, 0.045, 5), 0xe8a020, { y: 0.335, z: 0.17, rx: Math.PI / 2 }));
  ps.push(part(sph(1, 6, 5), comb, { y: 0.385, z: 0.12, sx: 0.012, sy: 0.03, sz: 0.04 }));
  ps.push(part(sph(1, 6, 5), comb, { y: 0.3, z: 0.16, sx: 0.012, sy: 0.022, sz: 0.012 }));
  for (const sx of [-1, 1]) {
    ps.push(eye(sx * 0.032, 0.345, 0.14, 0.008));
    ps.push(part(cyl(0.007, 0.009, 0.1, 4), 0xe0a838, { x: sx * 0.04, y: 0.05, z: 0 }));
    ps.push(part(box(0.04, 0.01, 0.06), 0xe0a838, { x: sx * 0.04, y: 0.005, z: 0.02 }));
  }
  for (let k = 0; k < 4; k++) ps.push(part(leafGeo(0.02, 0.006, 0.09), shade(c, 0.92 - k * 0.04), { y: 0.2 + k * 0.025, z: -0.13, rx: -0.9 - k * 0.2, rz: (k - 1.5) * 0.18 }));
  return merge(ps);
}

export function songbird(c = 0x8a5a2e, belly = 0xe8d2a0) {
  const ps = [];
  ps.push(part(sph(1, 10, 8), c, { y: 0.09, sx: 0.045, sy: 0.05, sz: 0.075 }));
  ps.push(part(sph(1, 8, 6), belly, { y: 0.075, z: 0.01, sx: 0.04, sy: 0.04, sz: 0.06 }));
  ps.push(part(sph(1, 8, 6), c, { y: 0.14, z: 0.06, sx: 0.034, sy: 0.034, sz: 0.036 }));
  ps.push(part(cone(0.011, 0.035, 5), 0xe8a020, { y: 0.138, z: 0.1, rx: Math.PI / 2 }));
  ps.push(part(box(0.035, 0.008, 0.08), shade(c, 0.8), { y: 0.085, z: -0.11, rx: 0.3 }));
  for (const sx of [-1, 1]) {
    ps.push(eye(sx * 0.024, 0.15, 0.075, 0.007));
    ps.push(part(sph(1, 7, 6), shade(c, 0.78), { x: sx * 0.043, y: 0.095, z: -0.01, sx: 0.012, sy: 0.035, sz: 0.06 }));
    ps.push(part(cyl(0.003, 0.003, 0.05, 3), 0x4a3a2a, { x: sx * 0.015, y: 0.025, z: 0 }));
  }
  return merge(ps);
}

export function egg() {
  const ps = [];
  const g = new THREE.SphereGeometry(1, 14, 12);
  ps.push(part(g, 0xf2e6cf, { y: 0.1, sx: 0.065, sy: 0.085, sz: 0.065 }, (x, y, z, h) => (y > 0.11 ? 0xf6ecd8 : 0xe9dcc2)));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.28;
    ps.push(part(cyl(0.006, 0.006, 0.12, 3), i % 2 ? 0xb8934f : 0x9a7a3a, { x: Math.cos(a) * 0.09, y: 0.025, z: Math.sin(a) * 0.09, rx: Math.PI / 2, rz: a, ry: a + Math.PI / 2 }));
  }
  ps.push(part(sph(1, 10, 5), 0xa88548, { y: 0.015, sx: 0.12, sy: 0.02, sz: 0.12 }));
  return merge(ps);
}

export function fish(c = 0x7a98ac) {
  const ps = [];
  // Pez tumbado sobre un costado (como presa en el suelo)
  ps.push(part(sph(1, 12, 8), c, { y: 0.04, sx: 0.04, sy: 0.07, sz: 0.15 }, (x, y, z, h) => (y < 0.04 ? 0xe4eaee : h)));
  ps.push(part(cone(0.06, 0.1, 4), shade(c, 0.85), { y: 0.04, z: -0.2, rx: -Math.PI / 2, sz: 0.4 }));
  ps.push(part(cone(0.03, 0.08, 4), shade(c, 0.8), { x: 0, y: 0.1, z: 0.0, rz: 0, sx: 0.4 }));
  ps.push(eye(0.03, 0.05, 0.1, 0.012, 0x0a0a0a));
  ps.push(part(sph(1, 6, 5), 0xd8e0e4, { x: 0.035, y: 0.04, z: 0.09, sx: 0.006, sy: 0.02, sz: 0.04 }));
  const g = merge(ps);
  g.rotateZ(Math.PI / 2); g.translate(0.07, 0, 0); // de pie a tumbado
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox.min.y, 0);
  return g;
}

export function cricket(c = 0x6a9a2a) {
  const ps = [];
  ps.push(part(sph(1, 8, 6), c, { y: 0.05, sx: 0.025, sy: 0.025, sz: 0.1 }));
  ps.push(part(sph(1, 8, 6), shade(c, 1.15), { y: 0.06, z: 0.1, sx: 0.022, sy: 0.026, sz: 0.03 }));
  for (const sx of [-1, 1]) {
    ps.push(eye(sx * 0.016, 0.075, 0.12, 0.007));
    ps.push(part(cyl(0.002, 0.002, 0.16, 3), 0x3a2a1a, { x: sx * 0.015, y: 0.1, z: 0.15, rx: 0.9, rz: sx * 0.3 }));
    ps.push(part(cyl(0.005, 0.007, 0.1, 4), shade(c, 0.8), { x: sx * 0.035, y: 0.06, z: -0.07, rx: 0.5, rz: sx * 0.5 }));
    ps.push(part(cyl(0.004, 0.005, 0.08, 4), shade(c, 0.9), { x: sx * 0.03, y: 0.03, z: 0.05, rz: sx * 0.9 }));
    ps.push(part(leafGeo(0.015, 0.003, 0.09), shade(c, 0.7), { x: sx * 0.015, y: 0.07, z: -0.03, rx: -0.15, rz: sx * 0.2 }));
  }
  return merge(ps);
}

export function apple() {
  const ps = [];
  const g = sph(1, 20, 16);
  ps.push(part(g, 0xd32f2f, { y: 0.3, sx: 0.3, sy: 0.27, sz: 0.3 }, (x, y, z, h) => (y > 0.5 ? 0xb71c1c : (z > 0.1 && x < 0 && y > 0.3 ? 0xe84a3a : h))));
  ps.push(part(cyl(0.012, 0.016, 0.1, 5), 0x5d4037, { y: 0.55, rx: 0.2 }));
  ps.push(part(leafGeo(0.05, 0.006, 0.1), 0x4c9a3c, { x: 0.015, y: 0.56, rx: -0.2, ry: 1.2 }));
  return merge(ps);
}

// ═══════════════ VOLADORES PEQUEÑOS ═══════════════
export function butterfly() {
  const body = merge([part(sph(1, 6, 5), 0x3a2a20, { sx: 0.007, sy: 0.007, sz: 0.035 }), part(sph(1, 6, 5), 0x3a2a20, { z: 0.04, sx: 0.009, sy: 0.009, sz: 0.01 })]);
  const wing = sg => merge([part(sph(1, 8, 5), 0xffffff, { x: sg * 0.03, z: 0.012, sx: 0.032, sy: 0.003, sz: 0.026 }), part(sph(1, 8, 5), 0xe8e8e8, { x: sg * 0.022, z: -0.02, sx: 0.02, sy: 0.003, sz: 0.018 })]);
  return { body, wingL: wing(1), wingR: wing(-1), shoulder: [0.004, 0.004, 0.01] };
}
export function dragonfly() {
  const body = merge([part(cyl(0.006, 0.004, 0.14, 5), 0x2a8fc0, { z: -0.04, rx: Math.PI / 2 }), part(sph(1, 7, 6), 0x1a6a90, { z: 0.04, sx: 0.014, sy: 0.014, sz: 0.016 }),
    part(sph(1, 5, 4), 0xc8e8f0, { x: 0.01, y: 0.005, z: 0.05, sx: 0.007, sy: 0.007, sz: 0.007 }), part(sph(1, 5, 4), 0xc8e8f0, { x: -0.01, y: 0.005, z: 0.05, sx: 0.007, sy: 0.007, sz: 0.007 })]);
  const wing = sg => merge([part(sph(1, 8, 4), 0xdff4f8, { x: sg * 0.045, z: 0.012, sx: 0.048, sy: 0.002, sz: 0.011 }), part(sph(1, 8, 4), 0xcfe8ee, { x: sg * 0.04, z: -0.008, sx: 0.042, sy: 0.002, sz: 0.011 })]);
  return { body, wingL: wing(1), wingR: wing(-1), shoulder: [0.006, 0.006, 0.02] };
}
export function bat() {
  const body = merge([part(sph(1, 8, 6), 0x2a2228, { sx: 0.03, sy: 0.03, sz: 0.05 }), part(sph(1, 7, 6), 0x2a2228, { y: 0.02, z: 0.05, sx: 0.025, sy: 0.025, sz: 0.025 }),
    part(cone(0.01, 0.03, 4), 0x2a2228, { x: 0.015, y: 0.05, z: 0.05 }), part(cone(0.01, 0.03, 4), 0x2a2228, { x: -0.015, y: 0.05, z: 0.05 })]);
  const wing = sg => merge([part(sph(1, 10, 4), 0x3a3038, { x: sg * 0.09, z: -0.005, sx: 0.1, sy: 0.003, sz: 0.045 })]);
  return { body, wingL: wing(1), wingR: wing(-1), shoulder: [0.02, 0.01, 0.01] };
}
