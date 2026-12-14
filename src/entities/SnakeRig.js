// Conjunto visual de una serpiente (tubo + cabeza + cascabel). Se usa en el juego y en la vista previa del menú.
import * as THREE from 'three';
import { createSnakeTube } from './SnakeTube.js';
import { createSnakeHead, createRattle } from './SnakeHead.js';

export function createRig(cfg, scene, maxPoints) {
  const tube = createSnakeTube(cfg, maxPoints);
  const head = createSnakeHead(cfg);
  scene.add(tube.mesh, head.group);
  let rattle = null;
  if (cfg.rattle) { rattle = createRattle(cfg); scene.add(rattle); }
  return { cfg, tube, head, rattle, yaw: null };
}

export function disposeRig(rig, scene) {
  if (!rig) return;
  scene.remove(rig.tube.mesh, rig.head.group);
  rig.tube.dispose(); rig.head.dispose();
  if (rig.rattle) { scene.remove(rig.rattle); rig.rattle.userData.dispose(); }
}

const _dir = new THREE.Vector3();

/**
 * Reconstruye el tubo y coloca cabeza y cascabel.
 * pts: puntos cabeza→cola (≥2); time en s; wiggle: multiplicador del movimiento de cola.
 * fallbackYaw: ángulo a usar si los dos primeros puntos coinciden.
 * Devuelve la información de la cola ({pos, dir}).
 */
export function updateRig(rig, pts, time, wiggle = 1, fallbackYaw = 0) {
  const { tail } = rig.tube.update(pts, time, wiggle);

  _dir.subVectors(pts[0], pts[1]);
  const targetYaw = _dir.lengthSq() < 1e-6 ? fallbackYaw : Math.atan2(_dir.x, _dir.z);
  if (rig.yaw === null) rig.yaw = targetYaw;
  let dy = targetYaw - rig.yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  rig.yaw += dy * 0.35;
  rig.head.group.position.copy(pts[0]);
  rig.head.group.rotation.y = rig.yaw;
  rig.head.animate(time);

  if (rig.rattle) {
    rig.rattle.position.copy(tail.pos).addScaledVector(tail.dir, 0.02);
    rig.rattle.rotation.y = Math.atan2(-tail.dir.x, -tail.dir.z) + Math.PI;
    rig.rattle.rotation.z = Math.sin(time * 40) * 0.08 * Math.min(1, wiggle);
  }
  return tail;
}
