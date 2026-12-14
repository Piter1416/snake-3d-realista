// Recintos de las Maravillas del Mundo: el tablero está DENTRO del monumento (arena del Coliseo, patio de la Muralla,
// plaza de Petra…) con gradas, escalones, agua y detalles. Todo se fusiona en una sola malla (un draw call) más el agua.
// Convención: el tablero es [-h, h] en x/z; la cámara fija mira desde +z, así que el lado frontal se deja bajo y abierto.
import * as THREE from 'three';
import { GRID } from '../core/State.js';
import { ctx } from './Scene.js';
import { physMat, disposeMat } from './Materials.js';
import { archMat, waterNormal } from './Textures.js';
import { part, merge, shade, FLORA } from './Models.js';

const PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, s = 4) => new THREE.ConeGeometry(r, h, s);

let group = null, P = [], rnd = Math.random;
const keep = [];                       // rectángulos ocupados por monumentos (el decorado no se coloca ahí)
const lcg = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** ¿Hay un monumento en este punto? (lo usa Decor para no plantar árboles dentro). */
export const inSurround = (x, z) => keep.some(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]);
const occupy = (x0, x1, z0, z1) => keep.push([x0, x1, z0, z1]);

// ── Piezas básicas (y = base de la pieza) ──────────────────────
const B = (x, y, z, w, h, d, c, ry = 0, j = 0.07) => { if (h > 0.001) P.push(part(box(w, h, d), j ? shade(c, 1 - j + rnd() * j * 2) : c, { x, y: y + h / 2, z, ry })); };
const Cy = (x, y, z, rt, rb, h, c, s = 10) => P.push(part(cyl(rt, rb, h, s), c, { x, y: y + h / 2, z }));
const Co = (x, y, z, r, h, c, s = 4) => P.push(part(cone(r, h, s), c, { x, y: y + h / 2, z, ry: s === 4 ? PI / 4 : 0 }));
const Sp = (x, y, z, r, c, sy = 1, sx = 1) => P.push(part(sph(r), c, { x, y, z, sy, sx, sz: sx }));
const prism = (w, hh, d) => {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, hh); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
};
const Pr = (x, y, z, w, hh, d, c, ry = 0) => P.push(part(prism(w, hh, d), c, { x, y, z, ry }));

/** Anillo rectangular alrededor del tablero: o = distancia interior, w = ancho; H = alturas por lado (n=fondo, s=frente). */
function ring(o, w, H, c, top = 0) {
  const L = o + w, m = o + w / 2;
  B(0, 0, -m, 2 * L, H.n, w, c); B(0, 0, m, 2 * L, H.s, w, c);
  B(-m, 0, 0, w, H.w, 2 * o, c); B(m, 0, 0, w, H.e, 2 * o, c);
  if (top) {
    const t = 0.05;
    if (H.n > 0) B(0, H.n, -m, 2 * L, t, w, top, 0, 0); if (H.s > 0) B(0, H.s, m, 2 * L, t, w, top, 0, 0);
    if (H.w > 0) B(-m, H.w, 0, w, t, 2 * o, top, 0, 0); if (H.e > 0) B(m, H.e, 0, w, t, 2 * o, top, 0, 0);
  }
}
const S4 = v => ({ n: v, s: v, e: v, w: v });

/** Escalera de n peldaños. axis 'z': sube hacia dir (±1) desde cz0; axis 'x' análogo. */
function stairs(axis, c0, other, width, n, rise, run, c, dir = -1) {
  for (let k = 0; k < n; k++) {
    const p = c0 + dir * (k + 0.5) * run;
    if (axis === 'z') B(other, 0, p, width, (k + 1) * rise, run, c, 0, 0.04); else B(p, 0, other, run, (k + 1) * rise, width, c, 0, 0.04);
  }
}

/** Plano de agua reflectante (rect: w×d; círculo: w = radio). */
function water(x, z, w, d, color, circle = false, y = 0.03) {
  const m = new THREE.Mesh(circle ? new THREE.CircleGeometry(w, 40) : new THREE.PlaneGeometry(w, d),
    physMat({ color, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, normalMap: waterNormal(), normalScale: new THREE.Vector2(0.35, 0.35) }));
  m.rotation.x = -PI / 2; m.position.set(x, y, z); group.add(m);
}

const MODEL_STONE = { m_taj: ['marble', 0.12], m_giza: ['sandstone', 0.09], m_chichen: ['ashlar', 0.14] };
// Piedra de cada recinto (el patrón se proyecta en triplanar sobre toda la arquitectura)
const STONE = { giza: ['sandstone', 0.14], petra: ['sandstone', 0.16], coliseo: ['sandstone', 0.2], taj: ['marble', 0.2], cristo: ['ashlar', 0.2] };

/** Coloca un monumento ya modelado en FLORA (m_*). */
function model(kind, x, z, sc) {
  const m = new THREE.Mesh(FLORA[kind](), archMat(...(MODEL_STONE[kind] || ['stone'])));
  m.position.set(x, 0, z); m.scale.setScalar(sc); m.castShadow = m.receiveShadow = true; group.add(m);
}

// ═══════════════ COLISEO DE ROMA ═══════════════
// Anfiteatro OVALADO como el original: el tablero está en el centro de la arena; alrededor, gradas escalonadas y la
// fachada de arcos en tres pisos más ático (arruinada al frente y al este, como hoy).
function coliseo(h) {
  const st = 0xdccaa0, st2 = 0xc2ae82, dark = 0x2e261c;
  const a = 1.45 * h + 2.5, b = 1.35 * h + 2.5, TH = 2.5;                  // semiejes de la arena (el tablero cabe con margen)
  const ex = (d, t) => [(a + d) * Math.cos(t), (b + d) * Math.sin(t)];     // punto de la elipse desplazada d hacia fuera (z+ = frente)
  const per = d => Math.PI * (3 * (a + b + 2 * d) - Math.sqrt((3 * (a + d) + (b + d)) * ((a + d) + 3 * (b + d))));
  // Pieza orientada según la tangente de la elipse
  const piece = (t, d, len, dep, y, hh, c) => {
    const [x, z] = ex(d, t), tx = -(a + d) * Math.sin(t), tz = (b + d) * Math.cos(t), ry = Math.atan2(-tz, tx);
    B(x, y, z, len, hh, dep, c, ry); return [x, z, ry];
  };
  const dark2 = (t, d, len, y, rw, rh, nrm) => {                           // hueco de arco apoyado en una cara del muro
    const [x, z] = ex(d, t), tx = -(a + d) * Math.sin(t), tz = (b + d) * Math.cos(t), ry = Math.atan2(-tz, tx);
    const nx = Math.cos(t) / (a + d), nz = Math.sin(t) / (b + d), nl = Math.hypot(nx, nz);
    B(x + nx / nl * nrm, y, z + nz / nl * nrm, rw, rh, 0.12, dark, ry, 0);
    if (rh > 1) P.push(part(sph(rw / 2, 8, 6), dark, { x: x + nx / nl * nrm, y: y + rh, z: z + nz / nl * nrm, sy: 0.35, ry }));
  };
  // Arena: disco de arena que rodea al tablero y muro del podio
  const sand = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0xd3b97c, roughness: 1 }));
  sand.rotation.x = -PI / 2; sand.scale.set(a, b, 1); sand.position.y = -0.012; sand.receiveShadow = true; group.add(sand);
  const N0 = Math.ceil(per(0) / 0.9);
  for (let i = 0; i < N0; i++) {                                           // muro del podio + 6 filas de gradas
    const t = (i / N0) * PI * 2, fr = Math.sin(t) > 0.3;
    piece(t, 0.25, per(0) / N0 * 1.2, 0.5, 0, 1.3, shade(st2, 0.95));
    for (let r = 0; r < 6; r++) {
      if (fr && r > 2) continue;
      const hh = fr ? 0.5 + r * 0.4 : 1.5 + r * 0.62, d = 0.5 + r + 0.5;
      piece(t, d, per(d) / N0 * 1.25, 1.02, 0, hh, r % 2 ? st2 : st);
    }
  }
  const dF = 6.9, T = 1.3, NF = Math.ceil(per(dF + T / 2) / 2.1);
  for (let i = 0; i < NF; i++) {
    const t = (i / NF) * PI * 2, sn = Math.sin(t), cs = Math.cos(t), len = per(dF + T / 2) / NF * 1.1;
    for (let tr = 0; tr < 4; tr++) {
      const front = sn > 0.3, east = cs > 0.35 && sn > -0.35 && sn < 0.3;
      if (front && (tr > 1 || (tr === 1 && sn < 0.75) || rnd() < 0.3)) continue;
      if (east && tr >= 2) continue;
      if (cs < -0.35 && sn > -0.3 && tr === 3 && sn > 0) continue;
      if (tr === 3 && sn > 0) continue;
      const y = tr * TH, hh = tr < 3 ? TH : 1.5, arch = tr < 3;
      piece(t, dF + T / 2, len, T, y, hh, tr % 2 ? st2 : st);
      for (const nrm of [-T / 2 - 0.02, T / 2 + 0.02]) dark2(t, dF + T / 2, len, y + (tr === 3 ? 0.4 : 0.35), arch ? 1.15 : 0.5, arch ? 1.75 : 0.7, nrm);
    }
  }
  occupy(-(a + dF + T + 2), a + dF + T + 2, -(b + dF + T + 2), b + dF + T + 2);
  return [Math.max(a, b) + dF + T - h, 11];
}

// ═══════════════ GRAN MURALLA CHINA ═══════════════
// El tablero es un patio fortificado sobre la muralla: muro trasero muy largo con torres, escaleras de subida y parapeto bajo al frente.
function tower(cx, cz, s, hg, c, roof, dark, y0 = 0) {
  B(cx, 0, cz, s, hg + y0, s, c);
  const hh = hg + y0;
  B(cx, hh, cz, s + 1.0, 0.45, s + 1.0, shade(c, 0.85));
  Co(cx, hh + 0.45, cz, s * 0.95, s * 0.5, roof, 4);
  for (const sg of [-1, 1]) for (const yy of [y0 + hg * 0.35, y0 + hg * 0.7]) {
    B(cx + sg * s / 2, yy, cz, 0.12, 1.0, 0.65, dark, 0, 0); B(cx, yy, cz + sg * s / 2, 0.65, 1.0, 0.12, dark, 0, 0);
  }
}
function muralla(h) {
  const c = 0xbba98c, c2 = 0xa39478, dark = 0x2a2018, roof = 0x8a3a2a, T = 3.0, o = h + 0.9, oB = h + 3.4, top = 3.4;
  const X = h + T + 0.9 + 60, x0 = h + T + 6;
  // La muralla original serpentea y trepa por las crestas: tras el patio sube hacia los lados siguiendo la montaña
  const path = x => { const u = Math.max(0, Math.abs(x) - x0); return [-(oB + T / 2) - Math.sin(u * 0.07) * 7 * Math.min(1, u / 12), Math.min(14, u * 0.2) + Math.sin(u * 0.13) * 0.8 * Math.min(1, u / 10)]; };
  for (let x = -X; x < X; x += 2.1) {
    const [z, y] = path(x), [z2, y2] = path(x + 2.1), ry = Math.atan2(-(z2 - z), 2.1);
    B(x + 1.05, 0, (z + z2) / 2, 2.4, top + Math.max(y, y2), T, c, ry);
    for (const dz of [-T / 2 + 0.25, T / 2 - 0.25]) B(x + 1.05 - Math.sin(ry) * dz, top + Math.max(y, y2), (z + z2) / 2 + Math.cos(ry) * dz, 0.95, 0.85, 0.5, c2, ry, 0.06);
  }
  const sideLen = oB + o;
  for (const sg of [-1, 1]) {                                              // muros laterales de retorno
    B(sg * (o + T / 2), 0, (o - oB) / 2, T, 3.0, sideLen, c);
    for (let z = -oB + 0.8; z < o; z += 1.5) { B(sg * (o + 0.25), 3.0, z, 0.5, 0.8, 0.95, c2); B(sg * (o + T - 0.25), 3.0, z, 0.5, 0.8, 0.95, c2); }
    B(sg * (o + T / 2), 0, o + T / 2, T + 0.8, 3.6, T + 0.8, shade(c, 0.95));    // bastión delantero bajo
    for (const dx of [-1, 0, 1]) B(sg * (o + T / 2) + dx * 1.2, 3.6, o + T / 2, 0.8, 0.7, 0.8, c2);
    tower(sg * (o + T / 2), -(oB + T / 2), 5.6, 6.6, shade(c, 1.02), roof, dark);   // torres traseras
  }
  for (const sg of [-1, 1]) for (const k of [0, 1, 2, 3]) { const x = sg * (x0 + 6 + k * 15), [z, y] = path(x); tower(x, z, 4.4, 5.4, c, roof, dark, y); }   // torres de vigía sobre la cresta
  for (const sg of [-1, 1]) {                                              // parapeto bajo frontal con entrada central
    const w = o + T - 2.2;
    B(sg * (2.2 + w / 2), 0, o + 0.3, w, 1.1, 0.6, c);
    for (let x = 2.4; x < o + T - 0.4; x += 1.3) B(sg * x, 1.1, o + 0.3, 0.6, 0.5, 0.6, c2);
  }
  B(0, 0, -(h + 1.95), 2 * o, 0.06, 2.9, 0x9a8c75, 0, 0.03);              // adoquines junto al muro
  B(0, 0, -oB + 0.06, 2.6, 2.8, 0.12, dark, 0, 0); B(0, 2.8, -oB + 0.1, 3.4, 0.45, 0.4, roof, 0, 0);   // puerta
  for (const sg of [-1, 1]) stairs('z', -(h + 0.88), sg * h * 0.55, 3.2, 7, 0.49, 0.36, shade(c, 1.08), -1);   // escaleras al adarve
  occupy(-X, X, -(oB + T + 12), -(h + 0.3));
  return [oB + T - h + 0.8, 9];
}

// ═══════════════ PETRA ═══════════════
// Cañón de roca rosada (el Siq) con la fachada del Tesoro (Al-Khazneh) al fondo y escalinata de entrada.
function petra(h) {
  const sc = clamp(h / 9, 1.1, 2.3), pal = [0xc9825a, 0xb86f48, 0xd8966a, 0xa85f3c, 0xc07a50], oC = h + 2.2;
  const rock = (cx, cz, w, d, H) => {
    const a = pal[Math.floor(rnd() * pal.length)], yaw = (rnd() - 0.5) * 0.25;
    B(cx, 0, cz, w, H * 0.5, d, a, yaw, 0.12); B(cx, H * 0.5, cz, w * 0.88, H * 0.32, d * 0.85, pal[Math.floor(rnd() * pal.length)], yaw, 0.12);
    B(cx, H * 0.82, cz, w * 0.7, H * 0.18, d * 0.65, pal[Math.floor(rnd() * pal.length)], yaw + 0.1, 0.12);
  };
  const Wf = 15 * sc;
  for (let x = -(oC + 5); x < oC + 5; x += 2.5) {                           // acantilado del fondo (con hueco para la fachada)
    if (Math.abs(x) < Wf / 2 + 0.5) continue;
    rock(x, -(oC + 2.2 + rnd()), 2.7, 4 + rnd() * 2, (8 + rnd() * 5) * (1 - Math.abs(x) / (oC + 12) * 0.2));
  }
  for (const sg of [-1, 1]) for (let z = -oC; z < h + 2; z += 2.5) {          // paredes del cañón a los lados
    const f = (z + oC) / (h + oC + 2);
    rock(sg * (oC + 1.5 + rnd() * 0.8), z, 3.4 + rnd(), 2.7, (9 + rnd() * 4) * (1 - f * 0.6));
  }
  for (const sg of [-1, 1]) for (const zt of [-h * 0.5, 0, h * 0.5]) {      // Tumbas Reales: puerta tallada y remate escalonado
    const xf = sg * (oC + 0.35), st0 = 0xd9956a;
    B(xf, 0, zt, 0.5, 3.4, 3.2, st0); B(xf - sg * 0.27, 0.2, zt, 0.1, 2.3, 1.2, 0x2a1a10, 0, 0);
    for (let k = 0; k < 3; k++) B(xf, 3.4 + k * 0.45, zt, 0.5, 0.45, 3.2 - k * 1.0, shade(st0, 1.08));
  }
  // Fachada del Tesoro tallada en la roca
  const zf = -(oC + 0.9), st = 0xdcab84, st2 = 0xe8bf98, dk = 0x2a1a10;
  rock(0, zf - 3 * sc, Wf + 3, 6 * sc, 13 * sc);
  B(0, 0, zf - 0.2, 14 * sc, 0.55 * sc, 2.4 * sc, shade(st, 0.9));
  stairs('z', zf + 4 * sc * 0.6 + 1.0, 0, 8 * sc, 5, 0.11 * sc * 2.6, 0.62 * sc, st2, -1);
  for (let i = 0; i < 6; i++) {
    const x = (-3.75 + i * 1.5) * sc;
    Cy(x, 0.55 * sc, zf - 0.1, 0.42 * sc, 0.46 * sc, 5 * sc, st2, 12); B(x, 5.55 * sc, zf - 0.1, 0.95 * sc, 0.28 * sc, 0.95 * sc, st);
  }
  B(0, 5.83 * sc, zf - 0.1, 10 * sc, 0.9 * sc, 1.7 * sc, st);              // arquitrabe
  Pr(0, 6.73 * sc, zf - 0.1, 10.4 * sc, 1.9 * sc, 1.5 * sc, st2);          // frontón
  B(0, 0.55 * sc, zf - 0.35, 2.2 * sc, 3.7 * sc, 0.2, dk, 0, 0); B(0, 4.25 * sc, zf - 0.3, 2.2 * sc, 0.3, 0.3, st2, 0, 0);
  for (const sg of [-1, 1]) B(sg * 4.6 * sc, 0.55 * sc, zf - 0.35, 1.0 * sc, 2.4 * sc, 0.2, dk, 0, 0);
  const zu = zf - 1.8 * sc;                                               // piso superior: tholos central y medios frontones
  Cy(0, 6.6 * sc, zu, 1.7 * sc, 1.75 * sc, 3.2 * sc, st2, 16); Co(0, 9.8 * sc, zu, 1.95 * sc, 1.5 * sc, shade(st, 0.9), 16); Sp(0, 11.55 * sc, zu, 0.35 * sc, st);
  for (const sg of [-1, 1]) {
    B(sg * 3.4 * sc, 6.6 * sc, zu, 2.6 * sc, 2.3 * sc, 1.4 * sc, st); Pr(sg * 3.4 * sc, 8.9 * sc, zu, 2.8 * sc, 1.0 * sc, 1.4 * sc, st2);
    B(sg * 3.4 * sc, 7.1 * sc, zu + 0.72 * sc, 0.9 * sc, 1.3 * sc, 0.1, dk, 0, 0);
  }
  B(0, 6.7 * sc, zu + 1.72 * sc, 1.4 * sc, 2.0 * sc, 0.1, dk, 0, 0);
  occupy(-(oC + 12), oC + 12, -(oC + 10), -(h + 0.3)); occupy(-(oC + 6), -(h + 0.3), -(oC + 10), h + 4); occupy(h + 0.3, oC + 6, -(oC + 10), h + 4);
  return [oC + 4 - h + 1, 17];
}

// ═══════════════ CRISTO REDENTOR ═══════════════
// Plaza del mirador con terrazas de granito, balaustrada y la escalinata hasta el pedestal de la estatua.
function cristo(h) {
  const w = 0xe9e7e0, g = 0xb8b6ae, o = h + 0.9, s = clamp(h / 14, 0.9, 1.7);
  ring(o, 2.2, { n: 0.3, s: 0.2, e: 0.3, w: 0.3 }, g, 0xd8d6ce);            // terraza baja
  ring(o + 2.2, 1.6, { n: 0.65, s: 0, e: 0.65, w: 0.65 }, shade(g, 1.06), 0xe0ded6);   // terraza alta (no al frente)
  const ob = o + 3.8, hb = 1.0;                                            // balaustrada: postes + pasamanos
  const bal = (cx, cz, len, alongX, y0) => {
    const n = Math.floor(len / 0.95);
    for (let i = 0; i <= n; i++) { const u = -len / 2 + (i / n) * len; Cy(alongX ? cx + u : cx, y0, alongX ? cz : cz + u, 0.13, 0.16, hb, w, 8); }
    B(cx, y0 + hb, cz, alongX ? len + 0.3 : 0.4, 0.14, alongX ? 0.4 : len + 0.3, w, 0, 0);
  };
  bal(0, -(ob + 0.2), 2 * (ob + 0.2), true, 0.65); bal(-(ob + 0.2), 0, 2 * ob, false, 0.65); bal(ob + 0.2, 0, 2 * ob, false, 0.65);
  bal(0, o + 0.4, 2 * (o + 0.4), true, 0.05);                              // frente: balaustrada baja
  // El Corcovado: colina rocosa con escalinata, pedestal escalonado y estatua
  const zc = -(ob + 3 + 9 * s), yb = 4.2 * s;
  P.push(part(cone(13 * s, yb * 1.15, 10), 0x8e8c84, { x: 0, y: yb * 0.57, z: zc }, (x, y, z, c) => (y > yb * 0.8 ? 0x6f9a58 : c)));
  P.push(part(cone(8 * s, yb * 0.9, 8), 0x6f7f60, { x: -10 * s, y: yb * 0.3, z: zc + 4 * s }));
  stairs('z', zc + 10 * s, 0, 5.5 * s, 9, yb / 9, 0.7 * s, 0xcfcdc4, -1);
  for (let k = 0; k < 5; k++) B(0, yb + k * 0.9 * s, zc, (15 - k * 1.8) * s, 0.9 * s, (12 - k * 1.6) * s, shade(g, 1 + k * 0.03));
  const y1 = yb + 4.5 * s;
  B(0, y1, zc, 4.4 * s, 4.2 * s, 3.8 * s, w); B(0, y1 + 4.2 * s, zc, 5 * s, 0.5 * s, 4.2 * s, shade(w, 0.92));
  const y0 = y1 + 4.7 * s;
  Cy(0, y0, zc, 0.8 * s, 1.4 * s, 8.6 * s, w, 14);                         // túnica
  B(0, y0 + 7.1 * s, zc, 13.6 * s, 0.85 * s, 0.85 * s, w, 0, 0.02);        // brazos
  for (const sg of [-1, 1]) { B(sg * 3.7 * s, y0 + 6.0 * s, zc, 1.0 * s, 1.6 * s, 0.8 * s, shade(w, 0.97)); B(sg * 6.9 * s, y0 + 6.9 * s, zc, 0.75 * s, 0.95 * s, 0.3 * s, w, 0, 0); }
  Cy(0, y0 + 8.4 * s, zc, 0.45 * s, 0.6 * s, 0.7 * s, w, 8); Sp(0, y0 + 9.6 * s, zc, 0.85 * s, w, 1.15);   // cuello y cabeza
  // Bahía de Guanabara al frente con el Pan de Azúcar
  water(0, h + 21, 200, 24, 0x2f7fa8);
  P.push(part(sph(1, 14, 10), 0x8c8e88, { x: h + 14, y: 0, z: h + 24, sx: 8, sy: 11, sz: 8 }, (x, y, z, c) => (y > 6 ? 0x5f8f4f : c)));
  occupy(-(ob + 8), ob + 8, zc - 14 * s, -(ob + 0.5)); occupy(-120, 120, h + 8, h + 36);
  return [ob + 1 - h + 1, 15 + 13 * s];
}

// ═══════════════ MACHU PICCHU ═══════════════
// Andenes (terrazas agrícolas) que suben alrededor de la plaza, casas incas con techo de paja, escalinata y el Huayna Picchu.
function machu(h) {
  const stone = 0x8f8d7e, grass = 0x6f9f4c, o = h + 0.9, rows = 6, rw = 1.7;
  for (let r = 0; r < rows; r++) {
    const hh = (r + 1) * 0.8;
    ring(o + r * rw, rw, { n: hh, e: hh, w: hh, s: r === 0 ? 0.4 : r === 1 ? 0.8 : 0 }, shade(stone, 1 - r * 0.02), r % 2 ? grass : shade(grass, 1.08));
    B(0, hh, -(o + r * rw + rw / 2), 2.4, 0.07, rw, 0xb8b6a6, 0, 0);          // escalinata de piedra que cruza cada andén
  }
  const top = rows * 0.8, zb = -(o + (rows - 1) * rw + rw / 2);
  const house = (x, z, ry) => {
    B(x, top, z, 2.8, 1.7, 2.3, 0xa39e8a, ry); Co(x, top + 1.7, z, 2.2, 1.5, 0xc7b36b, 4);
    B(x + Math.sin(ry) * 0, top + 0.05, z + 1.16, 0.7, 1.1, 0.1, 0x2a2418, ry, 0);
  };
  for (const x of [-h * 0.7, -h * 0.35, h * 0.35, h * 0.7]) house(x, zb, 0);
  house(-(o + (rows - 1) * rw + rw / 2), -h * 0.35, 0); house(o + (rows - 1) * rw + rw / 2, -h * 0.35, 0);
  B(0, top, zb, 2.2, 0.9, 2.2, 0xb0ad9c); B(0, top + 0.9, zb, 0.7, 0.7, 0.7, 0xc0bdac);   // Intihuatana
  const s = clamp(h / 12, 1, 2.2);                                          // Huayna Picchu al fondo
  P.push(part(cone(12 * s, 24 * s, 7), 0x5c7750, { x: 4 * s, y: 12 * s, z: -(o + rows * rw + 12 * s), sx: 1, sz: 1 }, (x, y, z, c) => (y > 20 * s ? 0x7d8a6e : c)));
  P.push(part(cone(8 * s, 14 * s, 6), 0x66815a, { x: -16 * s, y: 7 * s, z: -(o + rows * rw + 8 * s) }));
  water(-(o + rows * rw + 5), h * 0.3, 1.5, 9, 0x5a9ab0); B(-(o + rows * rw + 5), 0, h * 0.3 - 4.7, 2.2, 0.35, 0.4, stone);   // acequia inca
  occupy(-(o + rows * rw + 6), o + rows * rw + 6, zb - 6, -h); occupy(-30 * s, 30 * s, zb - 4 * rw * s - 12 * s, zb - 6);
  return [(o + rows * rw) - h + 1.5, 17];
}

// ═══════════════ CHICHÉN ITZÁ ═══════════════
// El tablero es el Juego de Pelota: muros con gradas inclinadas y aros de piedra; al fondo, El Castillo; a un lado, un cenote.
function chichen(h) {
  const c = 0xb8b098, c2 = 0x9d957d, dark = 0x2a2218, o = h + 1.2, sc = clamp(h / 10, 1, 2);
  for (const sg of [-1, 1]) {
    for (let r = 0; r < 3; r++) B(sg * (o + r * 1.3 + 0.65), 0, 0, 1.3, 0.9 + r * 0.9, 2 * (h + 3), shade(c, 1 - r * 0.03));   // taludes escalonados
    const xw = o + 3.9 + 0.6;
    B(sg * xw, 0, 0, 1.2, 4.6, 2 * (h + 3), shade(c, 1.04));               // muro de juego
    B(sg * xw, 4.6, 0, 1.6, 0.35, 2 * (h + 3), c2);                          // cornisa
    for (let z = -h - 2; z <= h + 2; z += 2.2) B(sg * (xw - 0.62), 3.0, z, 0.1, 0.45, 1.5, c2, 0, 0);   // friso tallado
    P.push(part(new THREE.TorusGeometry(0.85, 0.16, 8, 18), 0xcfc6a8, { x: sg * (xw - 0.65), y: 3.6, z: 0, ry: PI / 2 }));   // aro de piedra
    B(sg * xw, 4.95, -h * 0.55, 3.2, 1.7, 2.6, c); B(sg * xw, 6.65, -h * 0.55, 3.6, 0.35, 3.0, c2); B(sg * (xw - 1.62), 4.95, -h * 0.55, 0.1, 1.2, 0.8, dark, 0, 0);   // templete
  }
  const zp = -(h + 3.6 + 6.75 * sc);
  model('m_chichen', 0, zp, sc);                                          // El Castillo
  const cx = -(o + 3.9 + 0.6 + 6.5), cz = h * 0.15;                          // cenote con brocal de piedra
  Cy(cx, 0, cz, 5.3, 5.5, 0.28, shade(c2, 0.95), 28); water(cx, cz, 4.7, 0, 0x2f8f9a, true, 0.3);
  occupy(-(o + 14), -(o + 4.5), cz - 6.5, cz + 6.5);
  occupy(-9 * sc, 9 * sc, zp - 8 * sc, zp + 8 * sc);
  return [o + 6 - h + 1, 12 + 10 * sc];
}

// ═══════════════ TAJ MAHAL ═══════════════
// Jardín (el tablero) con canal reflectante y fuentes frente al mausoleo, escalinata de mármol y muros de arenisca roja con chhatris.
function chhatri(x, z, s = 1) {
  const m = 0xf2ede2;
  B(x, 3.2, z, 1.5 * s, 0.25, 1.5 * s, m);
  for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) Cy(x + dx * s, 3.45, z + dz * s, 0.1 * s, 0.12 * s, 1.5 * s, m, 8);
  B(x, 4.95, z, 1.5 * s, 0.2, 1.5 * s, m); Sp(x, 5.05, z, 0.8 * s, m, 0.75); Cy(x, 5.6 * s, z, 0.04, 0.06, 0.5, 0xe0b84a, 6);
}
function taj(h) {
  const red = 0xb4523a, mar = 0xf2ede2, o = h + 0.6, sc = clamp(h / 10, 1.2, 2.6);
  ring(o, 1.4, S4(0.14), mar);                                              // borde de mármol del jardín
  const zc = -(h + 2.6), W = 2 * (h + 5.5);
  water(0, zc, W, 2.4, 0x4f9fb4); B(0, 0, zc + 1.4, W, 0.16, 0.4, mar, 0, 0.02); B(0, 0, zc - 1.4, W, 0.16, 0.4, mar, 0, 0.02);   // canal reflectante
  for (let x = -h; x <= h; x += 3.2) { Cy(x, 0, zc, 0.2, 0.26, 0.55, mar, 8); Sp(x, 0.62, zc, 0.16, 0xdff4ff); }                  // fuentes
  const zPlat = -(h + 9.5);                                                 // fachada frontal de la plataforma del mausoleo
  B(0, 0, -(h + 6.9), W, 0.1, 4.6, 0xe6e0d2, 0, 0.02);                    // explanada de mármol
  stairs('z', zPlat + 3 * 0.65, 0, 7 * sc, 3, 0.4, 0.65, mar, -1);
  model('m_taj', 0, zPlat - 7.5 * sc, sc);
  const xw = h + 5.5;                                                      // muros laterales de arenisca roja con arcos
  for (const sg of [-1, 1]) {
    B(sg * xw, 0, -2.0, 1.2, 3.2, 2 * h + 5.6, red);
    for (let z = -(h + 3.2); z <= h + 0.4; z += 2.6) { B(sg * (xw - 0.62), 0.4, z, 0.1, 2.3, 1.5, 0x7a2e1e, 0, 0); Sp(sg * (xw - 0.62), 2.7, z, 0.75, 0x7a2e1e, 0.4, 0.1); B(sg * (xw - 0.64), 2.9, z, 0.06, 0.1, 1.9, mar, 0, 0); }
    chhatri(sg * xw, -(h + 4.3)); chhatri(sg * xw, h + 0.5); chhatri(sg * xw, -h * 0.35);
  }
  B(0, 0, h + 0.7, W - 1, 1.1, 0.6, red); B(0, 1.1, h + 0.7, W - 1, 0.12, 0.8, mar, 0, 0);   // muro bajo frontal
  occupy(-(xw + 2), xw + 2, zPlat - 15 * sc, -(h + 0.3));
  return [xw + 2 - h, 12 + 8 * sc];
}

// ═══════════════ PIRÁMIDES DE GIZA ═══════════════
// Plataforma de arena escalonada con obeliscos, la Esfinge a un lado y el Nilo con falucas al frente.
function giza(h) {
  const sd = 0xd8b878, sd2 = 0xbf9d5e, o = h + 0.9, sc = clamp(h / 9, 1.3, 3), ss = clamp(h / 10, 1.2, 2.4);
  ring(o, 1.6, { n: 0.4, s: 0.25, e: 0.4, w: 0.4 }, sd2, 0xe3c88a); ring(o + 1.6, 1.4, { n: 0.8, s: 0, e: 0.8, w: 0.8 }, shade(sd2, 0.95), 0xe3c88a);
  const ob = (x, z) => { B(x, 0, z, 1.3, 0.5, 1.3, sd2); B(x, 0.5, z, 0.8, 5.5, 0.8, 0xe0c890); Co(x, 6, z, 0.62, 0.9, 0xe0b84a, 4); };
  const k = o + 3.8; ob(-k, -k); ob(k, -k); ob(-k, 0); ob(k, 0);
  model('m_giza', 0, -(h + 8 + 5.8 * sc), sc);
  // Esfinge (mira hacia el tablero)
  const sx = -(h + 11 + 3 * ss), sz = -h * 0.2;
  B(sx, 0, sz, 7 * ss, 0.7 * ss, 10 * ss, 0xc9a762); B(sx, 0.7 * ss, sz - 0.4 * ss, 3.2 * ss, 2.6 * ss, 8.4 * ss, sd); B(sx, 0.7 * ss, sz + 4.4 * ss, 1.0 * ss, 0.9 * ss, 3.6 * ss, shade(sd, 1.06));
  for (const sg of [-1, 1]) B(sx + sg * 1.0 * ss, 0.7 * ss, sz + 5.0 * ss, 0.9 * ss, 0.9 * ss, 3.2 * ss, shade(sd, 1.06));
  Cy(sx, 3.2 * ss, sz + 3.0 * ss, 0.7 * ss, 0.9 * ss, 1.0 * ss, sd, 8); Sp(sx, 4.5 * ss, sz + 3.2 * ss, 1.0 * ss, shade(sd, 1.08), 1.15);
  B(sx, 3.5 * ss, sz + 2.5 * ss, 3.0 * ss, 2.2 * ss, 0.8 * ss, 0x4a6aa8, 0, 0.1);   // nemes
  // Nilo con falucas
  const zr = h + 11; water(0, zr, 160, 9, 0x3f8aa0);
  B(0, 0, zr - 4.8, 160, 0.12, 0.8, 0xc9a867, 0, 0.03); B(0, 0, zr + 4.8, 160, 0.12, 0.8, 0xc9a867, 0, 0.03);
  const boat = (x, z, ry, sl) => {
    B(x, 0.02, z, 5 * sl, 0.55, 1.5 * sl, 0x6a4a2e, ry, 0); B(x - Math.cos(ry) * 2.3 * sl, 0.2, z + Math.sin(ry) * 2.3 * sl, 1.2 * sl, 0.9, 1.5 * sl, 0x6a4a2e, ry, 0);
    Cy(x, 0.5, z, 0.06, 0.08, 4.4 * sl, 0x5a3a22, 6);
    P.push(part(prism(3.2 * sl, 3.6 * sl, 0.06), 0xf2ead8, { x, y: 1.0, z, ry }));
  };
  boat(-h * 0.5, zr - 1.2, 0.08, 1); boat(h * 0.6, zr + 1.4, -0.12, 1.15);
  occupy(-17 * sc, 17 * sc, -(h + 8 + 12 * sc), -(h + 1));
  occupy(sx - 6 * ss, sx + 6 * ss, sz - 7 * ss, sz + 8 * ss); occupy(-80, 80, zr - 5.5, zr + 5.5);
  return [o + 3 + 2 - h + 2, 10 + 9 * sc];
}

const BUILD = { coliseo, muralla, petra, cristo, machu, chichen, taj, giza };

/** Reconstruye el recinto del mapa. Devuelve [alcance del recinto, alcance total con monumentos al fondo], en casillas desde el borde del tablero. */
export function buildSurround(id) {
  if (group) {
    group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !o.material.userData.shared) disposeMat(o.material); });
    ctx.scene.remove(group); group = null;
  }
  keep.length = 0;
  const fn = BUILD[id];
  if (!fn) return [0, 0];
  group = new THREE.Group(); ctx.scene.add(group);
  P = []; rnd = lcg(id.length * 977 + id.charCodeAt(0) * 31 + 13);
  const ext = fn(GRID / 2);
  if (P.length) {
    const mesh = new THREE.Mesh(merge(P), archMat(...(STONE[id] || ['ashlar'])));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
  }
  P.forEach(g => g.dispose()); P = [];
  return ext;
}
