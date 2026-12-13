// Vista previa 3D de la serpiente elegida: segundo canvas con su propio renderer y escena.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SNAKE_TYPES } from '../entities/SnakeTypes.js';
import { createRig, disposeRig, updateRig } from '../entities/SnakeRig.js';

export function createSnakePreview(canvas) {
  let renderer = null, scene = null, camera = null, rig = null, raf = 0, typeKey = null, last = 0, angle = 0;
  const pts = [];

  function init() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223322, 0.7));
    const key = new THREE.DirectionalLight(0xfff2d8, 2.6); key.position.set(4, 6, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(0x88aaff, 1.4); rim.position.set(-4, 3, -4); scene.add(rim);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), new THREE.MeshStandardMaterial({ color: 0x1b2b24, roughness: 0.95 }));
    disc.rotation.x = -Math.PI / 2; scene.add(disc);
    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function setType(key) {
    typeKey = key;
    if (!renderer) return;
    disposeRig(rig, scene);
    rig = createRig(SNAKE_TYPES[key], scene);
    rig.yaw = null;
  }

  // Curva en S: cabeza a la derecha, cola a la izquierda
  function pose(time) {
    const r = SNAKE_TYPES[typeKey].radius + 0.03;
    pts.length = 0;
    for (let i = 0; i < 11; i++) {
      const x = 2.4 - i * 0.48;
      pts.push(new THREE.Vector3(x, r, Math.sin(x * 1.3 + 0.4) * 0.85));
    }
    return time;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    angle += dt * 0.35;
    pose();
    updateRig(rig, pts, now / 1000, 1, Math.PI / 2);
    camera.position.set(Math.cos(angle) * 6.2, 3.6, Math.sin(angle) * 6.2);
    camera.lookAt(0, 0.3, 0);
    renderer.render(scene, camera);
  }

  return {
    start(key) {
      if (!renderer) init();
      resize();
      setType(key || typeKey || 'cascabel');
      cancelAnimationFrame(raf); last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    setType(key) { if (renderer) setType(key); else typeKey = key; },
  };
}
