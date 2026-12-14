// Escena, cámara, renderer, postprocesado (SMAA + bloom + Output), luces PBR y tablero.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GRID } from '../core/State.js';
import { stdMat, makeNoiseTextures, LIGHT } from './Materials.js';

// Contexto compartido de render (se rellena en initScene)
export const ctx = {
  scene: null, camera: null, renderer: null, composer: null, bloom: null, smaa: null,
  hemiLight: null, sunLight: null, moonLight: null, sky: null, fillLight: null, headLight: null,
  floorMesh: null, floorMat: null, outerMat: null, envBase: null, quality: 'alta', wallMat: null, bushMat: null, starsMesh: null,
};
export const _dummy = new THREE.Object3D();

// Entorno de reflexión/luz indirecta: HDRI si existe en /public/hdri, si no RoomEnvironment
function initEnvironment() {
  const { renderer, scene } = ctx;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  // TODO (Fase 5): cargar HDRI con RGBELoader desde public/hdri y sustituirlo aquí.
}

export function initScene() {
  const scene = ctx.scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.FogExp2(0x7ec8a3, 0.018);

  const camera = ctx.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(-8, 10, 0);
  camera.lookAt(0, 0.5, 0);

  const renderer = ctx.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.info.autoReset = false; // el composer hace varios render(); reseteamos a mano cada frame
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.getElementById('game-container').appendChild(renderer.domElement);

  initEnvironment();

  // Postprocesado: Render → SMAA → Bloom sutil → Output (tone mapping + sRGB)
  const pr = renderer.getPixelRatio();
  const composer = ctx.composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  ctx.smaa = new SMAAPass(innerWidth * pr, innerHeight * pr);
  composer.addPass(ctx.smaa);
  ctx.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.2, 0.4, 0.85);
  composer.addPass(ctx.bloom);
  composer.addPass(new OutputPass());

  // Luces
  ctx.hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x8fbc8f, 0.6 * LIGHT.hemi);
  scene.add(ctx.hemiLight);

  const sun = ctx.sunLight = new THREE.DirectionalLight(0xfff8d0, 1.3 * LIGHT.sun);
  sun.position.set(15, 25, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 70;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  // Luna: segunda luz direccional con sombras suaves (solo una de las dos sombras se actualiza a la vez)
  const moon = ctx.moonLight = new THREE.DirectionalLight(0x9bb8ff, 0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03;
  scene.add(moon);

  ctx.fillLight = new THREE.DirectionalLight(0xfff0d8, 0.35 * LIGHT.sun);
  ctx.fillLight.position.set(-10, 18, -10);
  scene.add(ctx.fillLight);

  ctx.headLight = new THREE.PointLight(0x8fbc8f, 0.4 * 6, 5, 2);
  scene.add(ctx.headLight);

  scene.add(sun.target, moon.target);
  createBoard();
}

export function onResize() {
  const { camera, renderer, composer, smaa, bloom } = ctx;
  camera.aspect = innerWidth / innerHeight;
  camera.clearViewOffset(); // el bucle lo reaplica si hace falta
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  const pr = renderer.getPixelRatio();
  smaa.setSize(innerWidth * pr, innerHeight * pr);
  bloom.setSize(innerWidth, innerHeight);
}

// Suelo, muros con arbustos y estrellas instanciadas
let board = null;
const matTex = {};
export function createBoard() {
  const { scene } = ctx;
  if (board) {
    board.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    scene.remove(board);
  }
  board = new THREE.Group(); scene.add(board);

  if (!ctx.floorMat) {
    const floorTex = makeNoiseTextures({ seed: 7, octaves: 5, period: 4, strength: 2.2, repeat: 5, contrast: 0.3 });
    ctx.floorMat = stdMat({ color: 0x6bc47a, roughness: 0.9, metalness: 0, map: floorTex.map, normalMap: floorTex.normalMap, normalScale: new THREE.Vector2(0.8, 0.8) });
    const outerTex = makeNoiseTextures({ seed: 3, octaves: 5, period: 4, strength: 1.5, repeat: 30, contrast: 0.25 });
    ctx.outerMat = stdMat({ color: 0x35552f, roughness: 0.95, map: outerTex.map, normalMap: outerTex.normalMap });
    const wallTex = makeNoiseTextures({ seed: 21, octaves: 4, period: 6, strength: 1.6, repeat: 3, contrast: 0.22 });
    ctx.wallMat = stdMat({ color: 0x3a6b4a, roughness: 0.7, metalness: 0.05, map: wallTex.map, normalMap: wallTex.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) });
    ctx.bushMat = stdMat({ color: 0x4ec96a, roughness: 0.85, metalness: 0 });
  }
  // La textura se repite según el tamaño del tablero (misma densidad de detalle)
  const k = GRID / 3, R = 95 + GRID * 2;
  for (const t of [ctx.floorMat.map, ctx.floorMat.normalMap]) t.repeat.set(k, k);
  for (const t of [ctx.outerMat.map, ctx.outerMat.normalMap]) t.repeat.set(30 * R / 95, 30 * R / 95);

  ctx.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(GRID, GRID), ctx.floorMat);
  ctx.floorMesh.rotation.x = -Math.PI / 2;
  ctx.floorMesh.receiveShadow = true;
  board.add(ctx.floorMesh);

  const outer = new THREE.Mesh(new THREE.CircleGeometry(R, 48), ctx.outerMat);
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; outer.receiveShadow = true;
  board.add(outer);

  const h = 0.6, t = 0.3, half = GRID / 2;
  const walls = [
    { p: [0, h / 2, -half - t / 2], s: [GRID + t * 2, h, t] },
    { p: [0, h / 2, half + t / 2], s: [GRID + t * 2, h, t] },
    { p: [-half - t / 2, h / 2, 0], s: [t, h, GRID + t * 2] },
    { p: [half + t / 2, h / 2, 0], s: [t, h, GRID + t * 2] },
  ];
  const bushGeo = new THREE.IcosahedronGeometry(0.3, 1);
  const nb = Math.max(4, Math.round(GRID / 2.5));
  for (const w of walls) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(...w.s), ctx.wallMat);
    base.position.set(...w.p);
    base.castShadow = base.receiveShadow = true;
    board.add(base);
    for (let i = 0; i < nb; i++) {
      const pos = -half + 1 + (i / (nb - 1)) * (GRID - 2);
      const bush = new THREE.Mesh(bushGeo, ctx.bushMat);
      if (w.p[2] !== 0) bush.position.set(pos, h / 2 + 0.3, w.p[2]);
      else bush.position.set(w.p[0], h / 2 + 0.3, pos);
      bush.scale.setScalar(0.7 + Math.random() * 0.3);
      bush.castShadow = true;
      board.add(bush);
    }
  }

  if (!ctx.starsMesh) {
    const starCount = 80;
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
    ctx.starsMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), starMat, starCount);
    for (let i = 0; i < starCount; i++) {
      _dummy.position.set((Math.random() - 0.5) * 120, Math.random() * 40 + 6, (Math.random() - 0.5) * 120);
      _dummy.scale.setScalar(0.4 + Math.random() * 0.4);
      _dummy.updateMatrix();
      ctx.starsMesh.setMatrixAt(i, _dummy.matrix);
    }
    scene.add(ctx.starsMesh);
  }
}

// Tamaño del volumen de sombras (solo reasigna cuando cambia, para no recalcular proyecciones)
let _shadowExt = 0;
export function setShadowExtent(e) {
  if (e === _shadowExt) return;
  _shadowExt = e;
  for (const l of [ctx.sunLight, ctx.moonLight]) { Object.assign(l.shadow.camera, { left: -e, right: e, top: e, bottom: -e }); l.shadow.camera.updateProjectionMatrix(); }
}

// Sol y luna (y sus sombras) acompañan al jugador: el tablero puede ser mucho más grande que el volumen de sombra.
const _sunBase = new THREE.Vector3(), _moonBase = new THREE.Vector3(), _lastSun = new THREE.Vector3(), _lastMoon = new THREE.Vector3();
let _lightsInit = false;
export function followLights(c) {
  const { sunLight: sun, moonLight: moon } = ctx;
  if (!_lightsInit) { _lightsInit = true; _sunBase.copy(sun.position); _moonBase.copy(moon.position); _lastSun.copy(sun.position); _lastMoon.copy(moon.position); }
  if (sun.position.distanceToSquared(_lastSun) > 1e-6) _sunBase.copy(sun.position);   // DayNightCycle lo recolocó
  if (moon.position.distanceToSquared(_lastMoon) > 1e-6) _moonBase.copy(moon.position);
  sun.target.position.copy(c); moon.target.position.copy(c);
  sun.position.copy(_sunBase).add(c); moon.position.copy(_moonBase).add(c);
  _lastSun.copy(sun.position); _lastMoon.copy(moon.position);
}

// Calidad gráfica: ajusta pixelRatio, sombras y postprocesado
const QUALITY = {
  alta:  { pr: 1.5,  shadow: 2048, smaa: true,  bloom: true },
  media: { pr: 1.0,  shadow: 1024, smaa: true,  bloom: true },
  baja:  { pr: 0.75, shadow: 512,  smaa: false, bloom: false },
};

export function applyQuality(name) {
  const q = QUALITY[name] || QUALITY.alta;
  ctx.quality = QUALITY[name] ? name : 'alta';
  localStorage.setItem('snake3d_quality', ctx.quality);
  const { renderer, sunLight, smaa, bloom } = ctx;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pr));
  if (sunLight.shadow.mapSize.x !== q.shadow) {
    sunLight.shadow.mapSize.set(q.shadow, q.shadow);
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  }
  const moonSize = Math.min(q.shadow, 1024), moon = ctx.moonLight;
  if (moon.shadow.mapSize.x !== moonSize) {
    moon.shadow.mapSize.set(moonSize, moonSize);
    if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
  }
  smaa.enabled = q.smaa; bloom.enabled = q.bloom;
  onResize();
}
