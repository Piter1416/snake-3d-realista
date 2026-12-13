// Vista previa 3D de la presa elegida (canvas propio, igual que la de la serpiente).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createPreyMesh, PREYS, PREY_MIX } from '../entities/Food.js';

export function createPreyPreview(canvas) {
  let renderer = null, scene = null, camera = null, holder = null, raf = 0, last = 0, keyNow = 'manzana', mixTimer = 0;
  const keys = Object.keys(PREYS);

  function init() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223322, 0.7));
    const key = new THREE.DirectionalLight(0xfff2d8, 2.6); key.position.set(3, 6, 3); key.castShadow = true;
    key.shadow.mapSize.set(512, 512); scene.add(key);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshStandardMaterial({ color: 0x1b2b24, roughness: 0.95 }));
    disc.rotation.x = -Math.PI / 2; disc.receiveShadow = true; scene.add(disc);
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    camera.position.set(0, 2.0, 4.6); camera.lookAt(0, 0.6, 0);
    holder = new THREE.Group(); scene.add(holder);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function show(key) {
    keyNow = key === PREY_MIX ? keys[Math.floor(Math.random() * keys.length)] : key;
    holder.clear();
    const m = createPreyMesh(keyNow);
    m.scale.setScalar(2.6);
    holder.add(m);
  }

  let want = 'manzana';
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    holder.rotation.y += dt * 0.6;
    if (want === PREY_MIX) { mixTimer += dt; if (mixTimer > 1.6) { mixTimer = 0; show(PREY_MIX); } }
    renderer.render(scene, camera);
  }

  return {
    start(key) {
      if (!renderer) init();
      resize(); want = key; show(key);
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
    },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    set(key) { want = key; if (renderer) show(key); },
  };
}
