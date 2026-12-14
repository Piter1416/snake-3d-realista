// Bordes del tablero temáticos: cada mapa tiene su propio tipo de valla/muro (troncos, bloques de nieve, bambú…).
// Se reconstruye en applyTheme y cuando cambia el tamaño del tablero. Todo con InstancedMesh (pocas draw calls).
import * as THREE from 'three';
import { GRID } from '../core/State.js';
import { ctx, _dummy } from './Scene.js';

// kind: troncos (postes + travesaños) · bloques (muro apilado) · bambu (cañas verticales + travesaño)
export const BORDERS = {
  bosque:   { kind: 'troncos', color: 0x6a4a32, color2: 0x7a5a3a },
  desierto: { kind: 'bloques', color: 0xc99a5a, color2: 0xb88848 },
  sakura:   { kind: 'troncos', color: 0xa8323e, color2: 0xd9a0a8 },
  playa:    { kind: 'bambu',   color: 0xd8c08a, color2: 0xb89a62 },
  sabana:   { kind: 'bambu',   color: 0x9a7a45, color2: 0x7a5a30, tall: 1.25 },
  tundra:   { kind: 'bloques', color: 0xeaf4ff, color2: 0xc4dff2, emissive: 0x16304a, ei: 0.35 },
  selva:    { kind: 'bambu',   color: 0x6a9a3a, color2: 0x4a7a2a, tall: 1.5 },
  pantano:  { kind: 'troncos', color: 0x4a4a32, color2: 0x3a4a30 },
  montana:  { kind: 'bloques', color: 0x7a7a78, color2: 0x636361 },
  volcan:   { kind: 'bloques', color: 0x2a2422, color2: 0x1a1614, emissive: 0xff4a10, ei: 0.45 },
  muralla:  { kind: 'bloques', color: 0xb5a58a, color2: 0x9a8a70 },
  petra:    { kind: 'bloques', color: 0xc07a50, color2: 0xa0623a },
  cristo:   { kind: 'bloques', color: 0xe8e4dc, color2: 0xc8c4bc },
  machu:    { kind: 'bloques', color: 0x8a8a78, color2: 0x6a6a58 },
  chichen:  { kind: 'bloques', color: 0xb8b098, color2: 0x9a927a },
  coliseo:  { kind: 'bloques', color: 0xd8c8a0, color2: 0xb8a880 },
  taj:      { kind: 'bloques', color: 0xf4f0e8, color2: 0xd8d0c0, emissive: 0x302820, ei: 0.2 },
  giza:     { kind: 'bloques', color: 0xd8b878, color2: 0xb89858 },
};
export const borderName = id => ({ troncos: 'Cerca de troncos', bloques: 'Muro de bloques', bambu: 'Cerca de cañas' })[(BORDERS[id] || BORDERS.bosque).kind];

let group = null;

function mat(color, b) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.88, map: ctx.wallMat?.map, normalMap: ctx.wallMat?.normalMap, normalScale: new THREE.Vector2(0.6, 0.6),
    emissive: b.emissive ?? 0x000000, emissiveIntensity: b.ei ?? 0,
  });
}

function inst(geo, m, n) {
  const im = new THREE.InstancedMesh(geo, m, n);
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
  return im;
}

/** Reconstruye el borde según el tema (id de THEMES) y el tamaño actual del tablero. */
export function buildBorder(themeId) {
  if (group) {
    group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    ctx.scene.remove(group);
  }
  group = new THREE.Group(); ctx.scene.add(group);
  const b = BORDERS[themeId] || BORDERS.bosque, G = GRID, edge = G / 2 + 0.18;
  // Cuatro lados: [orientación, signo]. Un punto del lado = posición a lo largo (u) y fijo (edge)
  const sides = [['x', -1], ['x', 1], ['z', -1], ['z', 1]];
  const place = (side, u, y) => (side[0] === 'x' ? _dummy.position.set(u, y, side[1] * edge) : _dummy.position.set(side[1] * edge, y, u));

  if (b.kind === 'troncos') {
    // Postes cada 2 casillas + dos travesaños de tronco por lado
    const per = Math.floor(G / 2) + 1, posts = inst(new THREE.CylinderGeometry(0.1, 0.12, 1, 7), mat(b.color, b), per * 4);
    let i = 0;
    for (const s of sides) for (let k = 0; k < per; k++) {
      const u = -G / 2 + (k / (per - 1)) * G, h = 0.85 + ((k * 37) % 5) * 0.05;
      place(s, u, h / 2); _dummy.scale.set(1, h, 1); _dummy.rotation.set(0, 0, 0); _dummy.updateMatrix(); posts.setMatrixAt(i++, _dummy.matrix);
    }
    group.add(posts);
    const rail = new THREE.CylinderGeometry(0.07, 0.07, G + 0.5, 7), rm = mat(b.color2, b);
    for (const s of sides) for (const y of [0.3, 0.62]) {
      const m = new THREE.Mesh(rail, rm); m.castShadow = true;
      if (s[0] === 'x') { m.rotation.z = Math.PI / 2; m.position.set(0, y, s[1] * (edge + 0.1)); } else { m.rotation.x = Math.PI / 2; m.position.set(s[1] * (edge + 0.1), y, 0); }
      group.add(m);
    }
  } else if (b.kind === 'bloques') {
    // Muro de dos hileras de bloques ligeramente irregulares (la de arriba desplazada media casilla)
    const geo = new THREE.BoxGeometry(0.98, 0.5, 0.62), blocks = inst(geo, mat(b.color, b), G * 8 + 8);
    let i = 0, seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const s of sides) for (let layer = 0; layer < 2; layer++) for (let k = 0; k < G + layer; k++) {
      const u = -G / 2 + 0.5 + k - layer * 0.5, y = 0.25 + layer * 0.5 - (rnd() * 0.04);
      place(s, u, y);
      _dummy.rotation.set(0, (s[0] === 'x' ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.08, 0);
      _dummy.scale.set(0.92 + rnd() * 0.1, 0.9 + rnd() * 0.25 - layer * 0.1, 0.95 + rnd() * 0.2);
      _dummy.updateMatrix(); blocks.setMatrixAt(i++, _dummy.matrix);
    }
    blocks.count = i; group.add(blocks);
  } else { // bambú / cañas
    const step = 0.34, per = Math.floor(G / step), canes = inst(new THREE.CylinderGeometry(0.07, 0.09, 1, 6), mat(b.color, b), per * 4);
    let i = 0;
    for (const s of sides) for (let k = 0; k < per; k++) {
      const u = -G / 2 + (k + 0.5) * (G / per), h = (b.tall || 1) * (0.8 + ((k * 53) % 7) * 0.07);
      place(s, u, h / 2); _dummy.rotation.set((((k * 11) % 5) - 2) * 0.012, 0, (((k * 7) % 5) - 2) * 0.012); _dummy.scale.set(1, h, 1);
      _dummy.updateMatrix(); canes.setMatrixAt(i++, _dummy.matrix);
    }
    group.add(canes);
    const rail = new THREE.CylinderGeometry(0.06, 0.06, G + 0.5, 6), rm = mat(b.color2, b);
    for (const s of sides) {
      const m = new THREE.Mesh(rail, rm); m.castShadow = true;
      if (s[0] === 'x') { m.rotation.z = Math.PI / 2; m.position.set(0, 0.5, s[1] * (edge + 0.1)); } else { m.rotation.x = Math.PI / 2; m.position.set(s[1] * (edge + 0.1), 0.5, 0); }
      group.add(m);
    }
  }
  _dummy.rotation.set(0, 0, 0); _dummy.scale.setScalar(1);
}
