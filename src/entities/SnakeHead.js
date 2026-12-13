// Cabeza detallada: ojos con brillo, pupilas, fosas nasales y lengua bífida animada.
import * as THREE from 'three';
import { physMat, stdMat, disposeMat } from '../world/Materials.js';

export function createSnakeHead(cfg) {
  const r = cfg.radius;
  const group = new THREE.Group();
  const mats = [];
  const track = m => { mats.push(m); return m; };

  // Dimensiones de la cabeza (la víbora la tiene más triangular y plana)
  const tri = cfg.head === 'triangular';
  const hw = r * (tri ? 1.45 : 1.3), hh = r * (tri ? 0.85 : 1.05), hl = r * (tri ? 2.1 : 1.75);

  const skin = track(physMat({ color: cfg.colorHead, roughness: 0.35, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.3,
    ...(cfg.emissive ? { emissive: cfg.emissive, emissiveIntensity: 0.5 } : {}) }));
  const headGeo = new THREE.SphereGeometry(1, 24, 18);
  headGeo.scale(hw, hh, hl);
  if (tri) { // estrechar el hocico: vértices delanteros más juntos en X
    const p = headGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i) / hl;
      if (z > 0) p.setX(i, p.getX(i) * (1 - 0.55 * z));
    }
    headGeo.computeVertexNormals();
  }
  const skull = new THREE.Mesh(headGeo, skin);
  skull.castShadow = true;
  group.add(skull);

  // Capucha (cobra): disco aplanado tras la cabeza con marca clara
  if (cfg.hood) {
    const hoodGeo = new THREE.SphereGeometry(1, 20, 14); hoodGeo.scale(r * 1.55, r * 1.05, r * 0.3);
    const hood = new THREE.Mesh(hoodGeo, skin); hood.position.set(0, 0, -hl * 0.72); hood.castShadow = true;
    const markGeo = new THREE.SphereGeometry(1, 14, 10); markGeo.scale(r * 0.55, r * 0.5, r * 0.08);
    const mark = new THREE.Mesh(markGeo, track(stdMat({ color: cfg.accent, roughness: 0.6 })));
    mark.position.set(0, -r * 0.05, -hl * 0.72 - r * 0.26);
    group.add(hood, mark);
  }

  // Ojos
  const white = track(physMat({ color: 0xf4f1e6, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }));
  const pupilMat = track(physMat({ color: 0x0a0a0a, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 }));
  const eyeGeo = new THREE.SphereGeometry(r * 0.34, 16, 12);
  const pupilGeo = new THREE.SphereGeometry(r * 0.19, 12, 10);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, white);
    eye.position.set(sx * hw * (tri ? 0.72 : 0.62), hh * 0.38, hl * 0.4);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(sx * -0.02, 0.02, r * 0.22);
    if (cfg.pupil === 'vertical') pupil.scale.set(0.4, 1.15, 1); // pupila vertical (víbora)
    eye.add(pupil);
    group.add(eye);
    eyes.push(eye);
  }

  // Fosas nasales
  const nostrilMat = track(stdMat({ color: 0x151515, roughness: 0.8 }));
  const nostrilGeo = new THREE.SphereGeometry(r * 0.07, 8, 6);
  for (const sx of [-1, 1]) {
    const n = new THREE.Mesh(nostrilGeo, nostrilMat);
    n.position.set(sx * hw * (tri ? 0.12 : 0.25), hh * 0.25, hl * (tri ? 0.93 : 0.9));
    group.add(n);
  }

  // Lengua bífida: el grupo se escala en Z desde la boca
  const tongueMat = track(stdMat({ color: 0xd0213a, roughness: 0.6 }));
  const tongue = new THREE.Group();
  tongue.position.set(0, -hh * 0.2, hl * 0.92);
  const L = r * 1.1, th = r * 0.045;
  const stemGeo = new THREE.CylinderGeometry(th, th, L, 6).rotateX(Math.PI / 2).translate(0, 0, L / 2);
  tongue.add(new THREE.Mesh(stemGeo, tongueMat));
  const prongGeo = new THREE.CylinderGeometry(th * 0.7, th * 0.4, L * 0.45, 5).rotateX(Math.PI / 2).translate(0, 0, L * 0.225);
  for (const sx of [-1, 1]) {
    const prong = new THREE.Mesh(prongGeo, tongueMat);
    prong.position.z = L;
    prong.rotation.y = sx * 0.4;
    tongue.add(prong);
  }
  tongue.scale.z = 0.001; tongue.visible = false;
  group.add(tongue);

  let nextFlick = 1.5, flickStart = -1;

  /** Animación: lengua cada 2–3 s (dos "latigazos") y parpadeo ocasional. */
  function animate(time) {
    if (flickStart < 0 && time >= nextFlick) flickStart = time;
    if (flickStart >= 0) {
      const k = (time - flickStart) / 0.55;
      if (k >= 1) { flickStart = -1; nextFlick = time + 2 + Math.random(); tongue.visible = false; }
      else { tongue.visible = true; tongue.scale.z = Math.max(0.001, Math.abs(Math.sin(k * Math.PI * 2))); tongue.rotation.y = Math.sin(k * 30) * 0.12; }
    }
    if (Math.random() < 0.004) {
      eyes.forEach(e => { e.scale.y = 0.1; });
      setTimeout(() => eyes.forEach(e => { e.scale.y = 1; }), 110);
    }
  }

  function dispose() {
    group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    mats.forEach(disposeMat);
  }
  return { group, animate, dispose, headLength: hl };
}

// Cascabel: anillos escalonados al final de la cola
export function createRattle(cfg) {
  const g = new THREE.Group();
  const mat = stdMat({ color: 0xcdb98a, roughness: 0.55, metalness: 0.05 });
  for (let i = 0; i < 4; i++) {
    const s = 1 - i * 0.14;
    const m = new THREE.Mesh(new THREE.SphereGeometry(cfg.radius * 0.5 * s, 10, 8), mat);
    m.scale.set(1, 0.9, 0.7);
    m.position.z = i * cfg.radius * 0.42;
    m.castShadow = true;
    g.add(m);
  }
  g.userData.dispose = () => { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); disposeMat(mat); };
  return g;
}
