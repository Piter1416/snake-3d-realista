// Fauna ambiental: animales que caminan/saltan por los bordes del mapa (huyen si la serpiente se acerca)
// y criaturas voladoras (aves, mariposas, libélulas, murciélagos) con alas animadas.
// Todo va en InstancedMesh: un draw call por especie (y 3 por especie voladora).
import * as THREE from 'three';
import { GRID, state } from '../core/State.js';
import { ctx } from './Scene.js';
import { stdMat, disposeMat, detailMat } from './Materials.js';
import * as M from './Models.js';
import { audio, setAmbientFauna } from '../core/Audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const bird = o => () => M.bird(o);
const quad = o => () => M.quadruped(o);

// ── Catálogo de especies ────────────────────────────────────────
// type: 'walk' (camina), 'hop' (a saltos), 'fly' (vuela en círculos).  s = escala; speed en celdas/s.
const SPECIES = {
  ciervo:  { type: 'walk', s: 1.35, speed: 0.55, model: quad({ body: 0xa0703c, belly: 0xe6d2ac, legLen: 0.5, bw: 0.15, bh: 0.19, bl: 0.4, neckLen: 0.34, neckAng: 0.55, headR: 0.085, snout: 1.5, ears: 'long', horns: 'antlers', hornC: 0xd6c394, tail: 0.1 }) },
  reno:    { type: 'walk', s: 1.3, speed: 0.5, model: quad({ body: 0x8a7a68, belly: 0xf0ece4, legLen: 0.45, bw: 0.17, bh: 0.2, bl: 0.38, neckLen: 0.28, neckAng: 0.7, headR: 0.09, snout: 1.3, ears: 'round', horns: 'antlers', hornC: 0xc9b894, tail: 0.08 }) },
  cebra:   { type: 'walk', s: 1.3, speed: 0.6, model: quad({ body: 0xf1efe8, pattern: 'stripes', legLen: 0.52, bw: 0.16, bh: 0.2, bl: 0.42, neckLen: 0.3, neckAng: 0.75, headR: 0.09, snout: 1.6, ears: 'round', tail: 0.18 }) },
  jirafa:  { type: 'walk', s: 1.25, speed: 0.4, model: quad({ body: 0xd9a441, pattern: 'spots', legLen: 0.9, bw: 0.14, bh: 0.19, bl: 0.38, neckLen: 0.95, neckAng: 0.28, headR: 0.075, snout: 1.5, ears: 'round', horns: 'ossicones', tail: 0.22 }) },
  camello: { type: 'walk', s: 1.3, speed: 0.4, model: quad({ body: 0xc9a56a, humps: 1, legLen: 0.58, bw: 0.15, bh: 0.2, bl: 0.45, neckLen: 0.45, neckAng: 0.5, headR: 0.085, snout: 1.5, ears: 'round', tail: 0.12 }) },
  cabra:   { type: 'walk', s: 1.5, speed: 0.6, model: quad({ body: 0xe8e4da, legLen: 0.32, bw: 0.12, bh: 0.15, bl: 0.3, neckLen: 0.18, neckAng: 0.7, headR: 0.07, snout: 1.3, ears: 'round', horns: 'curved', hornC: 0x4a4036, tail: 0.06 }) },
  zorro:   { type: 'walk', s: 1.7, speed: 0.8, model: quad({ body: 0xeceef2, belly: 0xffffff, legLen: 0.17, bw: 0.085, bh: 0.1, bl: 0.2, legR: 0.02, neckLen: 0.1, neckAng: 1.0, headR: 0.06, snout: 1.8, ears: 'long', tail: 0.3, tailR: 0.06 }) },
  garza:   { type: 'walk', s: 3.4, speed: 0.35, model: bird({ body: 0xe8eaee, wing: 0xdfe2e8, belly: 0xffffff, beak: 0xe0a030, neck: 0.12, legs: 0.15, tailLen: 0.05 }), ground: true },
  grulla:  { type: 'walk', s: 3.4, speed: 0.3, model: bird({ body: 0xf4f4f4, wing: 0x1a1a1a, belly: 0xffffff, head: 0xd22a2a, beak: 0xe8c060, neck: 0.14, legs: 0.16, tailLen: 0.05 }), ground: true },
  panda:   { type: 'walk', s: 1.9, speed: 0.3, model: () => M.ANIMALS.panda() },
  llama:   { type: 'walk', s: 1.5, speed: 0.45, model: () => M.ANIMALS.llama() },
  capibara:{ type: 'walk', s: 2.3, speed: 0.4, model: () => M.ANIMALS.capibara() },
  jaguar:  { type: 'walk', s: 1.9, speed: 0.7, model: () => M.ANIMALS.jaguar() },
  lobo:    { type: 'walk', s: 1.8, speed: 0.8, model: () => M.ANIMALS.lobo() },
  elefante:{ type: 'walk', s: 1.5, speed: 0.3, model: () => M.ANIMALS.elefante() },
  coyote:  { type: 'walk', s: 1.8, speed: 0.8, model: () => M.ANIMALS.coyote() },
  iguana:  { type: 'walk', s: 4.2, speed: 0.6, model: () => M.ANIMALS.iguana() },
  lagarto: { type: 'walk', s: 4.2, speed: 0.9, model: () => M.lizard(0x6a8a3a) },
  cangrejo:{ type: 'walk', s: 3.2, speed: 0.8, model: () => M.crab(0xd2452e), side: true },
  conejo:  { type: 'hop', s: 2.6, speed: 1.7, hopH: 0.28, model: () => M.rabbit(0x9a8268) },
  rana:    { type: 'hop', s: 3.2, speed: 0.9, hopH: 0.2, model: () => M.frog(0x4f9a3a) },

  gorrion:   { type: 'fly', s: 1.4, speed: 2.2, r: [5, 13], h: [3, 8], flap: 22, amp: 0.9, model: bird({ body: 0x8a6a45, wing: 0x5a4630, belly: 0xe0d0b0, span: 0.14, chord: 0.05, tailLen: 0.08 }), tints: [0xffffff, 0xe8d8c0, 0xc8b8a0] },
  loro:      { type: 'fly', s: 1.7, speed: 2.6, r: [6, 14], h: [3, 7], flap: 20, amp: 0.9, model: bird({ body: 0x2faa4a, wing: 0x1f7a3a, belly: 0xe8c030, beak: 0xd23a2a, span: 0.2, chord: 0.07, tailLen: 0.22 }), tints: [0xffffff, 0xff9a9a, 0x9ab8ff] },
  aguila:    { type: 'fly', s: 2.5, speed: 2.0, r: [8, 16], h: [8, 13], flap: 5, amp: 0.3, model: bird({ body: 0x4a3524, wing: 0x3a2a1c, belly: 0x6a5236, head: 0xf0ece4, beak: 0xe8b020, span: 0.4, chord: 0.12, tailLen: 0.14 }) },
  gaviota:   { type: 'fly', s: 2.0, speed: 2.4, r: [6, 15], h: [4, 9], flap: 9, amp: 0.5, model: bird({ body: 0xf4f4f4, wing: 0xb8c2c8, belly: 0xffffff, beak: 0xe8a020, span: 0.3, chord: 0.08, tailLen: 0.1 }) },
  buitre:    { type: 'fly', s: 2.5, speed: 1.8, r: [9, 17], h: [8, 12], flap: 4, amp: 0.25, model: bird({ body: 0x2a2420, wing: 0x1c1814, belly: 0x3a3430, head: 0xc07a6a, beak: 0x8a7a5a, span: 0.42, chord: 0.13, tailLen: 0.12 }) },
  buho:      { type: 'fly', s: 2.2, speed: 1.6, r: [5, 11], h: [3, 7], flap: 9, amp: 0.55, night: true, model: bird({ body: 0xb8956a, wing: 0x8a6a45, belly: 0xefe2c8, beak: 0x5a4a3a, span: 0.28, chord: 0.1, tailLen: 0.08 }) },
  murcielago:{ type: 'fly', s: 1.8, speed: 3.0, r: [3, 8], h: [2.5, 6], flap: 14, amp: 1.0, night: true, wob: 0.8, model: () => M.bat() },
  mariposa:  { type: 'fly', s: 1.3, speed: 0.8, r: [1.5, 4.5], h: [0.7, 2.5], flap: 14, amp: 1.0, wob: 0.6, model: () => M.butterfly(), tints: [0xffd34a, 0xff8a3a, 0xffffff, 0x8ab8ff, 0xff9ac8] },
  libelula:  { type: 'fly', s: 1.5, speed: 1.6, r: [2, 6], h: [0.5, 1.8], flap: 40, amp: 0.25, wob: 0.5, model: () => M.dragonfly(), tints: [0xffffff, 0xa8ffe0, 0xffb0b0] },
};

// ── Estado global del módulo ────────────────────────────────────
let group = null;
let herds = [];               // una entrada por especie con sus individuos
let night = 0;                // 0 = día, 1 = noche (lo fija el ciclo día/noche)
const _o = new THREE.Object3D(); _o.rotation.order = 'YXZ';
const _bm = new THREE.Matrix4(), _t = new THREE.Matrix4(), _r = new THREE.Matrix4(), _wm = new THREE.Matrix4();

export function setFaunaTime(v) { night = v.night; audio.night = v.night; }

// Coordenadas locales de cada franja (lado 0..3): a = a lo largo del borde, d = distancia al tablero.
function toWorld(side, a, d, out) {
  const e = (GRID / 2) + d;
  if (side === 0) { out.x = a; out.z = -e; } else if (side === 1) { out.x = a; out.z = e; }
  else if (side === 2) { out.x = -e; out.z = a; } else { out.x = e; out.z = a; }
}
function toLocal(side, x, z) {
  return side < 2 ? { a: x, d: (side === 0 ? -z : z) - (GRID / 2) } : { a: z, d: (side === 2 ? -x : x) - (GRID / 2) };
}

const _pos = { x: 0, z: 0 };
const normAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

// ── Construcción ────────────────────────────────────────────────
function disposeFauna() {
  if (!group) return;
  group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) disposeMat(o.material); });
  ctx.scene.remove(group); group = null; herds = [];
}

/** list: [{ sp: 'ciervo', n: 2, d: [1.6, 9] }, ...] */
export function buildFauna(list = []) {
  disposeFauna();
  group = new THREE.Group(); ctx.scene.add(group);
  setAmbientFauna(list.map(i => i.sp));   // las llamadas ambientales suenan solo con la fauna de este mapa
  for (const item of list) {
    const sp = SPECIES[item.sp];
    if (!sp) continue;
    const cnt = Math.round(item.n * Math.min(3, Math.max(1, GRID / 15)));
    const mat = detailMat({ side: THREE.DoubleSide });
    const herd = { sp, item, animals: [], d: item.d || [1.8, 9], vis: 0 };
    if (sp.type === 'fly') {
      const m = sp.model();
      herd.body = new THREE.InstancedMesh(m.body, mat, cnt);
      herd.wl = new THREE.InstancedMesh(m.wingL, mat, cnt);
      herd.wr = new THREE.InstancedMesh(m.wingR, mat, cnt);
      herd.shoulder = m.shoulder;
      herd.meshes = [herd.body, herd.wl, herd.wr];
      for (let i = 0; i < cnt; i++) {
        const R = rnd(sp.r[0], sp.r[1]);
        herd.animals.push({ cx: rnd(-8, 8), cz: rnd(-8, 8), r: R, h: rnd(sp.h[0], sp.h[1]), dir: Math.random() < 0.5 ? 1 : -1,
          th: Math.random() * 6.28, w: sp.speed / R * rnd(0.85, 1.15), ph: Math.random() * 6.28, sc: rnd(0.85, 1.15) });
        if (sp.tints) { const c = new THREE.Color(pick(sp.tints)); herd.meshes.forEach(mm => mm.setColorAt(i, c)); }
      }
    } else {
      let g = sp.model(); if (g.body) g = g.body;   // aves terrestres (garza, grulla): su modelo trae cuerpo + alas; aquí solo el cuerpo
      g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, 0); // pies en y = 0
      herd.body = new THREE.InstancedMesh(g, mat, cnt);
      herd.meshes = [herd.body];
      herd.body.castShadow = true; herd.body.receiveShadow = true;
      for (let i = 0; i < cnt; i++) {
        const side = Math.floor(Math.random() * 4);
        const a = { side, a: rnd(-(GRID / 2) - 8, (GRID / 2) + 8), d: rnd(herd.d[0], herd.d[1]), ta: 0, td: 0, moving: false, timer: rnd(0, 4),
          head: Math.random() * 6.28, ph: Math.random() * 6.28, sc: rnd(0.85, 1.15), flee: false };
        a.ta = a.a; a.td = a.d; herd.animals.push(a);
      }
    }
    herd.meshes.forEach(mm => { mm.frustumCulled = false; group.add(mm); });
    herds.push(herd);
  }
}

// ── Actualización ───────────────────────────────────────────────
export function updateFauna(now, dt) {
  if (!herds.length) return;
  const t = now / 1000;
  const head = state.running && !state.gameOverState && state.vis.pos.length ? state.vis.pos[0] : null;

  for (const herd of herds) {
    const { sp } = herd;
    // Visibilidad día/noche: las especies nocturnas solo salen de noche, las diurnas se "duermen"
    const active = sp.night ? night > 0.55 : night < 0.8;
    herd.vis += ((active ? 1 : 0) - herd.vis) * Math.min(1, dt * 1.5);
    if (sp.type === 'fly') updateFlyers(herd, t, dt); else updateWalkers(herd, t, dt, head);
    for (const m of herd.meshes) { m.instanceMatrix.needsUpdate = true; m.visible = herd.vis > 0.02; }
  }
}

function updateFlyers(herd, t, dt) {
  const { sp, animals, body, wl, wr, shoulder } = herd;
  for (let i = 0; i < animals.length; i++) {
    const a = animals[i];
    a.th += a.w * a.dir * dt;
    const wob = sp.wob ? Math.sin(t * 2.3 + a.ph) * sp.wob : 0;
    const R = a.r + wob;
    const x = a.cx + Math.cos(a.th) * R, z = a.cz + Math.sin(a.th) * R;
    const y = a.h + Math.sin(t * 0.7 + a.ph) * 0.5 + (sp.wob ? Math.sin(t * 3.1 + a.ph) * 0.25 : 0);
    // Rumbo = tangente de la trayectoria circular; alabeo hacia el interior del giro
    const heading = Math.atan2(-Math.sin(a.th) * a.dir, Math.cos(a.th) * a.dir);
    _o.position.set(x, y, z);
    _o.rotation.set(Math.cos(t * 0.9 + a.ph) * 0.06, heading, a.dir * 0.3 + (sp.wob ? Math.sin(t * 2 + a.ph) * 0.2 : 0));
    _o.scale.setScalar(sp.s * a.sc * herd.vis);
    _o.updateMatrix();
    body.setMatrixAt(i, _o.matrix);
    // Aleteo: cada ala gira alrededor del hombro (ángulo base + oscilación)
    const flap = 0.15 + Math.sin(t * sp.flap + a.ph) * sp.amp;
    _wm.copy(_o.matrix);
    _t.makeTranslation(shoulder[0], shoulder[1], shoulder[2]); _r.makeRotationZ(flap);
    wl.setMatrixAt(i, _bm.copy(_wm).multiply(_t).multiply(_r));
    _t.makeTranslation(-shoulder[0], shoulder[1], shoulder[2]); _r.makeRotationZ(-flap);
    wr.setMatrixAt(i, _bm.copy(_wm).multiply(_t).multiply(_r));
  }
  if (body.instanceColor) { wl.instanceColor.needsUpdate = wr.instanceColor.needsUpdate = body.instanceColor.needsUpdate = true; }
}

function updateWalkers(herd, t, dt, head) {
  const { sp, animals, body, d: dr } = herd;
  const hop = sp.type === 'hop';
  for (let i = 0; i < animals.length; i++) {
    const a = animals[i];
    toWorld(a.side, a.a, a.d, _pos);

    // Huida: si la cabeza de la serpiente está cerca, se aleja corriendo
    let speedMul = 1;
    if (head) {
      const dx = _pos.x - head.x, dz = _pos.z - head.z, dist = Math.hypot(dx, dz);
      if (dist < 4.5) {
        const k = 6 / Math.max(dist, 0.3);
        const l = toLocal(a.side, _pos.x + dx * k, _pos.z + dz * k);
        a.ta = THREE.MathUtils.clamp(l.a, -(GRID / 2) - 9, (GRID / 2) + 9); a.td = THREE.MathUtils.clamp(l.d, dr[0], dr[1]);
        a.moving = true; a.timer = 0; speedMul = 3;
      }
    }

    // Máquina de estados simple: quieto → elige destino cercano en su franja → camina → quieto
    if (!a.moving) {
      a.timer -= dt;
      if (a.timer <= 0) {
        a.ta = THREE.MathUtils.clamp(a.a + rnd(-4, 4), -(GRID / 2) - 9, (GRID / 2) + 9);
        a.td = THREE.MathUtils.clamp(a.d + rnd(-2.5, 2.5), dr[0], dr[1]);
        a.moving = true;
      }
    }
    let pitch = 0, roll = 0, lift = 0;
    if (a.moving) {
      const da = a.ta - a.a, dd = a.td - a.d, dist = Math.hypot(da, dd);
      const phaseSpeed = hop ? 7 : sp.speed * 5.5 * speedMul;
      a.ph += dt * phaseSpeed;
      const hopK = hop ? Math.max(0, Math.sin(a.ph)) : 1;      // los saltadores solo avanzan en el aire
      const step = Math.min(dist, sp.speed * speedMul * dt * hopK);
      if (dist < 0.08) { a.moving = false; a.timer = rnd(1.5, 6); }
      else {
        a.a += da / dist * step; a.d += dd / dist * step;
        // El rumbo se calcula en el mundo (la franja puede estar rotada)
        const w0 = { x: _pos.x, z: _pos.z }; toWorld(a.side, a.a, a.d, _pos);
        const target = Math.atan2(_pos.x - w0.x, _pos.z - w0.z) + (sp.side ? Math.PI / 2 : 0);
        if (_pos.x !== w0.x || _pos.z !== w0.z) a.head += normAngle(target - a.head) * Math.min(1, dt * 6);
      }
      if (hop) { lift = hopK * sp.hopH; pitch = -Math.cos(a.ph) * 0.3 * (hopK > 0 ? 1 : 0); }
      else { lift = Math.abs(Math.sin(a.ph)) * 0.015 * sp.s; roll = Math.sin(a.ph) * 0.05; }
    } else if (!hop && sp.ground) {
      pitch = Math.max(0, Math.sin(t * 1.3 + a.ph * 5)) * 0.35; // picoteo
    }
    toWorld(a.side, a.a, a.d, _pos);
    _o.position.set(_pos.x, lift, _pos.z);
    _o.rotation.set(pitch, a.head, roll);
    _o.scale.setScalar(sp.s * a.sc * herd.vis);
    _o.updateMatrix();
    body.setMatrixAt(i, _o.matrix);
  }
}
