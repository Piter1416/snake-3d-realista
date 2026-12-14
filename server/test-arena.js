// Prueba de carga de la arena sin red: 120 jugadores simulados + bots, mide coste por tick y tamaño de snapshot.
import { Arena } from './arena.js';
const a = new Arena({ capacity: 120 });
for (let i = 1; i <= 120; i++) a.addPlayer(i, 'J' + i, i % 10);
let worst = 0, total = 0, deaths = 0, bytes = 0;
const N = 600;
for (let t = 0; t < N; t++) {
  for (const s of a.snakes.values()) if (!s.bot && Math.random() < 0.15) a.input(s.id, Math.random() < 0.5 ? -1 : 1);
  const t0 = performance.now(); a.step(); const dt = performance.now() - t0;
  worst = Math.max(worst, dt); total += dt;
  for (const s of a.snakes.values()) if (!s.alive && !s.bot) { deaths++; a.respawn(s.id); }
  if (t % 50 === 0) { const sn = JSON.stringify(a.snapshotFor(1)); bytes = Math.max(bytes, sn.length); }
}
let ok = true;
// Consistencia: cada celda ocupada pertenece a una serpiente viva que la contiene
for (const [k, id] of a.occ) { const s = a.snakes.get(id); if (!s || !s.alive || !s.seg.some(p => a.key(p.x, p.y) === k)) { ok = false; break; } }
console.log(`step medio ${(total / N).toFixed(2)} ms, peor ${worst.toFixed(2)} ms, muertes ${deaths}, snapshot máx ${bytes} B, serpientes ${a.snakes.size}, comida ${a.food.size}`);
console.log('top:', a.leaderboard(3).map(e => `${e.name}:${e.score}`).join(' '));
if (!ok) { console.error('FALLO: mapa de ocupación inconsistente'); process.exit(1); }
if (total / N > 20) { console.error('FALLO: tick demasiado lento'); process.exit(1); }
console.log('OK arena');
