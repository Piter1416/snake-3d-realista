// Cuerpo de la serpiente: UN solo mesh (tubo) generado desde una CatmullRomCurve3.
// La geometría usa buffers preasignados y se reescribe cada frame (sin crear geometrías nuevas).
import * as THREE from 'three';
import { GRID } from '../core/State.js';
import { physMat, disposeMat, makeScaleTextures } from '../world/Materials.js';

const RADIAL = 10;              // lados del tubo
const PER_SEG = 6;              // muestras por segmento de cuadrícula
const scaleCache = new Map();   // normal maps de escamas compartidos entre serpientes (no se liberan)
function getScales(cells, strength) {
  const k = cells + '/' + strength;
  if (!scaleCache.has(k)) scaleCache.set(k, makeScaleTextures({ cells, strength }));
  return scaleCache.get(k);
}
const UP = new THREE.Vector3(0, 1, 0);

const _c = new THREE.Color();
const _t = new THREE.Vector3(), _pt = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();

function hexToRgb(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }
const mix = (a, b, t) => a + (b - a) * t;

export function createSnakeTube(cfg, MAX_POINTS = Math.min(GRID * GRID + 2, 500)) {
  const MAX_RINGS = MAX_POINTS * (PER_SEG + 1) + 2;
  const vCount = MAX_RINGS * (RADIAL + 1);
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3);
  const col = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2);

  // Índices fijos para el máximo de anillos; se dibuja solo el prefijo necesario
  const idx = new Uint32Array((MAX_RINGS - 1) * RADIAL * 6);
  let k = 0;
  for (let i = 0; i < MAX_RINGS - 1; i++) {
    for (let j = 0; j < RADIAL; j++) {
      const a = i * (RADIAL + 1) + j, b = (i + 1) * (RADIAL + 1) + j;
      idx[k++] = a; idx[k++] = a + 1; idx[k++] = b;
      idx[k++] = b; idx[k++] = a + 1; idx[k++] = b + 1;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.setDrawRange(0, 0);

  // Piel PBR con normal map de escamas
  const scales = getScales(cfg.rough ? 6 : 8, cfg.rough ? 5 : 3);
  const material = physMat({
    vertexColors: true, roughness: cfg.rough ? 0.55 : 0.35, metalness: 0.1,
    clearcoat: cfg.rough ? 0.3 : 0.6, clearcoatRoughness: 0.3,
    normalMap: scales.normalMap, normalScale: new THREE.Vector2(0.7, 0.7),
    ...(cfg.emissive ? { emissive: cfg.emissive, emissiveIntensity: 0.5 } : {}),
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  const cHead = hexToRgb(cfg.colorHead), cTail = hexToRgb(cfg.colorTail), cAcc = hexToRgb(cfg.accent);
  const cYellow = hexToRgb(0xf2c230);
  const out = [0, 0, 0];

  // Color de un vértice: degradado cabeza→cola + patrón de la especie
  // u = posición en el degradado cabeza→cola (0..1), s = distancia a la punta de la cola (celdas)
  function skinColor(u, s, cosA) {
    const g = u;
    let r = mix(cHead[0], cTail[0], g), gr = mix(cHead[1], cTail[1], g), b = mix(cHead[2], cTail[2], g);
    let m = 0, c2 = cAcc;
    switch (cfg.pattern) {
      case 'bands':    if (Math.sin(s * 3.2) > 0.55) m = 0.65; break;
      case 'blotches': if (Math.sin(s * 2.4) > 0.35 && cosA > 0.1) m = 0.7; break;
      case 'zigzag': { const f = Math.abs((s * 1.3) % 1 * 2 - 1); if (cosA > 0.55 + 0.4 * f) m = 0.75; break; }
      case 'coral': {
        const f = (s * 0.9) % 1;
        if (f >= 0.45 && f < 0.55) { m = 1; c2 = cYellow; }
        else if (f >= 0.55 && f < 0.9) { m = 1; c2 = cAcc; }
        else if (f >= 0.9) { m = 1; c2 = cYellow; }
        break;
      }
      case 'fineBands': if (Math.sin(s * 5.5) > 0.7) m = 0.55; break;
      case 'ovalSpots': {
        if (Math.sin(s * 2.4) > 0.45 && cosA > 0.25) m = 0.85;
        else if (Math.sin(s * 2.4 + 1.6) > 0.7 && Math.abs(cosA) < 0.25) m = 0.6;
        break;
      }
      case 'lattice': { const th = Math.acos(Math.max(-1, Math.min(1, cosA))); if (Math.abs(Math.sin(s * 2.0 + th * 2.2)) < 0.2 && cosA > -0.3) m = 0.85; break; }
      case 'stripes': { if (cosA > 0.86) m = 0.95; else if (Math.abs(cosA) < 0.14) m = 0.9; break; }
      case 'glow': { const w = 0.5 + 0.5 * Math.sin(s * 2 - u * 4); r = mix(r, 1, w * 0.2); gr = mix(gr, 1, w * 0.2); b = mix(b, 1, w * 0.2); break; }
    }
    // vientre más claro
    const belly = cosA < -0.4 ? 0.25 : 0;
    out[0] = mix(mix(r, c2[0], m), 0.95, belly);
    out[1] = mix(mix(gr, c2[1], m), 0.92, belly);
    out[2] = mix(mix(b, c2[2], m), 0.8, belly);
    return out;
  }

  const tail = { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1) };
  // Buffers de trabajo reutilizados (cero asignaciones por frame)
  const ptX = new Float32Array(MAX_POINTS + 4), ptY = new Float32Array(MAX_POINTS + 4), ptZ = new Float32Array(MAX_POINTS + 4);
  const sx = new Float32Array(MAX_RINGS), sy = new Float32Array(MAX_RINGS), sz = new Float32Array(MAX_RINGS), ss = new Float32Array(MAX_RINGS), sl = new Float32Array(MAX_RINGS);
  // Catmull-Rom uniforme (un eje)
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

  /**
   * points: posiciones cabeza→cola (≥2). time en segundos.
   * wiggleScale: multiplicador (p. ej. 0 si el juego está pausado).
   *
   * Todo se mide en distancia real (celdas) y se ancla a la PUNTA DE LA COLA, no al número de puntos:
   * así, cuando la serpiente crece, la piel, el degradado, el afinado y la oscilación de la cola
   * no saltan ni se deslizan (antes dependían de i/S y de la distancia a la cabeza).
   */
  function update(points, time, wiggleScale = 1) {
    // 1) Polilínea sin puntos repetidos (al crecer, el último punto coincide con el anterior un tick)
    let m = 0;
    for (let i = 0; i < points.length && m < MAX_POINTS; i++) {
      const p = points[i];
      if (m > 0 && Math.abs(p.x - ptX[m - 1]) + Math.abs(p.y - ptY[m - 1]) + Math.abs(p.z - ptZ[m - 1]) < 1e-4) continue;
      ptX[m] = p.x; ptY[m] = p.y; ptZ[m] = p.z; m++;
    }
    if (m < 2) { geo.setDrawRange(0, 0); return { tail }; }

    // 2) Muestreo con densidad constante (PER_SEG muestras por celda) mediante Catmull-Rom
    let R = 0;
    for (let i = 0; i < m - 1 && R < MAX_RINGS - 2; i++) {
      const i0 = Math.max(0, i - 1), i2 = i + 1, i3 = Math.min(m - 1, i + 2);
      const seg = Math.hypot(ptX[i2] - ptX[i], ptY[i2] - ptY[i], ptZ[i2] - ptZ[i]);
      const k = Math.max(1, Math.ceil(seg * PER_SEG));
      for (let j = 0; j < k && R < MAX_RINGS - 2; j++, R++) {
        const t = j / k;
        sx[R] = cr(ptX[i0], ptX[i], ptX[i2], ptX[i3], t);
        sy[R] = cr(ptY[i0], ptY[i], ptY[i2], ptY[i3], t);
        sz[R] = cr(ptZ[i0], ptZ[i], ptZ[i2], ptZ[i3], t);
        sl[R] = i + t;                       // posición en "puntos" desde la cabeza
      }
    }
    sx[R] = ptX[m - 1]; sy[R] = ptY[m - 1]; sz[R] = ptZ[m - 1]; sl[R] = m - 1; R++;
    ss[0] = 0;
    for (let i = 1; i < R; i++) ss[i] = ss[i - 1] + Math.hypot(sx[i] - sx[i - 1], sy[i] - sy[i - 1], sz[i] - sz[i - 1]);
    const L = ss[R - 1], taper = Math.min(1.8, L * 0.6);

    // 3) Anillos del tubo
    const amp = 0.17 * cfg.wiggle * wiggleScale;
    const prevT = _pt.set(0, 0, 1);
    for (let i = 0; i < R; i++) {
      const a = Math.max(0, i - 1), b = Math.min(R - 1, i + 1);
      _t.set(sx[b] - sx[a], sy[b] - sy[a], sz[b] - sz[a]);
      if (_t.lengthSq() < 1e-10) _t.copy(prevT); else _t.normalize();
      prevT.copy(_t);
      _b.crossVectors(_t, UP).normalize();      // lateral
      _n.crossVectors(_b, _t).normalize();      // "arriba"

      const s = ss[i], dT = L - s;              // distancia desde la cabeza / hasta la punta de la cola
      // Coordenada de la piel: cada punto del cuerpo es SIEMPRE el mismo trozo de piel (avanza con la serpiente),
      // así que el dibujo se ancla al índice del punto y no a distancias medidas (que oscilan en las curvas y hacían "nadar" las rayas).
      const skin = sl[i];
      const grad = Math.pow(Math.min(1, s / 14), 0.8);
      // Oscilación sinusoidal: crece hacia la cola; su fase va anclada a la cola
      const w = Math.pow(Math.max(0, Math.min(1, 1 - dT / 7)), 2) * Math.min(1, s / 2.5);
      const off = Math.sin(time * cfg.wiggleSpeed + dT * 2.1) * amp * w;
      const cx = sx[i] + _b.x * off, cy = sy[i], cz = sz[i] + _b.z * off;

      // Radio: constante, afinado en los últimos ~1.8 celdas (-40%) y punta cerrada
      let f = 1;
      if (dT < taper) f = 1 - 0.4 * (1 - dT / taper);
      if (dT < 0.25) f *= 1 - 0.9 * (1 - dT / 0.25);
      const r = cfg.radius * f;

      for (let j = 0; j <= RADIAL; j++) {
        const ang = (j / RADIAL) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        const nx = ca * _n.x + sa * _b.x, ny = ca * _n.y + sa * _b.y, nz = ca * _n.z + sa * _b.z;
        const v = i * (RADIAL + 1) + j, v3 = v * 3;
        pos[v3] = cx + nx * r; pos[v3 + 1] = cy + ny * r; pos[v3 + 2] = cz + nz * r;
        nor[v3] = nx; nor[v3 + 1] = ny; nor[v3 + 2] = nz;
        const c = skinColor(grad, skin, ca);
        col[v3] = c[0]; col[v3 + 1] = c[1]; col[v3 + 2] = c[2];
        uv[v * 2] = (j / RADIAL) * cfg.scaleRepeat;
        uv[v * 2 + 1] = skin * 0.53 * cfg.scaleRepeat * (cfg.radius / 0.3);
      }
      if (i === R - 1) { tail.pos.set(cx, cy, cz); tail.dir.copy(_t); }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.attributes.uv.needsUpdate = true;
    geo.setDrawRange(0, (R - 1) * RADIAL * 6);
    return { tail };
  }

  function dispose() { geo.dispose(); disposeMat(material); }
  return { mesh, update, dispose, tail };
}
