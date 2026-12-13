// Overlay de depuración (F3): FPS, draw calls y triángulos.
import { ctx } from '../world/Scene.js';

let el = null, visible = false, frames = 0, last = performance.now();

export function toggleDebug() {
  visible = !visible;
  if (!el) {
    el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:300;padding:6px 10px;font:12px monospace;' +
      'background:rgba(0,0,0,.6);color:#9f9;border-radius:6px;pointer-events:none;white-space:pre';
    document.body.appendChild(el);
  }
  el.style.display = visible ? 'block' : 'none';
}

export function updateDebug(now) {
  if (!visible) return;
  frames++;
  if (now - last < 500) return;
  const fps = Math.round(frames * 1000 / (now - last));
  frames = 0; last = now;
  const info = ctx.renderer.info.render;
  el.textContent = `FPS ${fps}\nDraw calls ${info.calls}\nTriángulos ${info.triangles}`;
}
