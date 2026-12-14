// Simulación autoritativa de una sala. El servidor decide movimiento, comida y colisiones;
// los clientes solo envían giros (izquierda/derecha) y reciben snapshots.
export const GRID_MP = 31;
export const TICK_MS = 140;
const MAX_FOOD = 6;
const COLORS = [0x4caf50, 0xe53935, 0x1e88e5, 0xfdd835];

export class Game {
  constructor() {
    this.snakes = new Map();   // id -> { id, seg:[{x,y}], dir, nextDir, alive, score, color }
    this.food = [];
    this.tick = 0;
    this.running = false;
  }

  /** Coloca a los jugadores en las esquinas/lados y arranca. */
  start(playerIds, meta) {
    this.snakes.clear(); this.food = []; this.tick = 0; this.running = true;
    const m = 4, c = Math.floor(GRID_MP / 2), q = Math.floor(GRID_MP / 4);
    const spawns = [
      { x: m, y: c, dir: { x: 1, y: 0 } }, { x: GRID_MP - 1 - m, y: c, dir: { x: -1, y: 0 } },
      { x: c, y: m, dir: { x: 0, y: 1 } }, { x: c, y: GRID_MP - 1 - m, dir: { x: 0, y: -1 } },
      { x: m, y: q, dir: { x: 1, y: 0 } }, { x: GRID_MP - 1 - m, y: GRID_MP - 1 - q, dir: { x: -1, y: 0 } },
      { x: GRID_MP - 1 - q, y: m, dir: { x: 0, y: 1 } }, { x: q, y: GRID_MP - 1 - m, dir: { x: 0, y: -1 } },
    ];
    playerIds.slice(0, 8).forEach((id, i) => {
      const s = spawns[i], info = meta?.get(id) || {};
      this.snakes.set(id, { id, name: info.name || 'Jugador', skin: info.skin | 0, seg: [{ x: s.x, y: s.y }, { x: s.x - s.dir.x, y: s.y - s.dir.y }], dir: { ...s.dir }, nextDir: { ...s.dir }, alive: true, score: 0, color: COLORS[i % COLORS.length], queue: [] });
    });
    while (this.food.length < MAX_FOOD) this.spawnFood();
  }

  /** Giro tipo tanque: delta -1 (izquierda) o 1 (derecha), sin inversión de 180°. */
  input(id, delta) {
    const s = this.snakes.get(id);
    if (!s || !s.alive || (delta !== -1 && delta !== 1)) return;
    if (s.queue.length >= 2) return;
    const d = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
    s.queue.push(delta === -1 ? { x: d.y, y: -d.x } : { x: -d.y, y: d.x });
  }

  occupied() {
    const set = new Set();
    for (const s of this.snakes.values()) if (s.alive) for (const p of s.seg) set.add(p.x + ',' + p.y);
    for (const f of this.food) set.add(f.x + ',' + f.y);
    return set;
  }

  spawnFood() {
    const occ = this.occupied();
    for (let tries = 0; tries < 200; tries++) {
      const x = Math.floor(Math.random() * GRID_MP), y = Math.floor(Math.random() * GRID_MP);
      if (!occ.has(x + ',' + y)) { this.food.push({ x, y }); return; }
    }
  }

  /** Avanza un tick. Devuelve true si la partida terminó. */
  step() {
    if (!this.running) return true;
    this.tick++;
    const heads = new Map();
    for (const s of this.snakes.values()) {
      if (!s.alive) continue;
      if (s.queue.length) s.nextDir = s.queue.shift();
      s.dir = { ...s.nextDir };
      heads.set(s.id, { x: s.seg[0].x + s.dir.x, y: s.seg[0].y + s.dir.y });
    }
    const dead = new Set();
    for (const [id, h] of heads) {
      const s = this.snakes.get(id);
      const eats = this.food.some(f => f.x === h.x && f.y === h.y);
      if (h.x < 0 || h.x >= GRID_MP || h.y < 0 || h.y >= GRID_MP) { dead.add(id); continue; }
      for (const o of this.snakes.values()) {
        if (!o.alive) continue;
        // La cola se libera salvo que esa serpiente coma este tick
        const grows = o.id === id ? eats : this.food.some(f => f.x === heads.get(o.id)?.x && f.y === heads.get(o.id)?.y);
        const body = grows ? o.seg : o.seg.slice(0, -1);
        if (body.some(p => p.x === h.x && p.y === h.y)) { dead.add(id); break; }
      }
    }
    // Choque frontal: dos cabezas en la misma celda
    const seen = new Map();
    for (const [id, h] of heads) {
      const k = h.x + ',' + h.y;
      if (seen.has(k)) { dead.add(id); dead.add(seen.get(k)); } else seen.set(k, id);
    }
    for (const [id, h] of heads) {
      const s = this.snakes.get(id);
      if (dead.has(id)) continue;
      s.seg.unshift(h);
      const fi = this.food.findIndex(f => f.x === h.x && f.y === h.y);
      if (fi >= 0) { this.food.splice(fi, 1); s.score++; } else s.seg.pop();
    }
    // Las serpientes muertas se convierten en comida (una de cada tres celdas) y desaparecen
    for (const id of dead) {
      const s = this.snakes.get(id);
      s.alive = false;
      s.seg.forEach((p, i) => { if (i % 3 === 0 && this.food.length < 40) this.food.push({ x: p.x, y: p.y }); });
      s.seg = [];
    }
    while (this.food.length < MAX_FOOD) this.spawnFood();

    const alive = [...this.snakes.values()].filter(s => s.alive);
    if (this.snakes.size > 1 ? alive.length <= 1 : alive.length === 0) this.running = false;
    return !this.running;
  }

  /** Snapshot compacto (posiciones como pares planos). */
  snapshot(elapsed) {
    return {
      t: 'snap', tick: this.tick, tickMs: TICK_MS, elapsed, running: this.running, grid: GRID_MP,
      snakes: [...this.snakes.values()].map(s => ({ id: s.id, n: s.name, k: s.skin, alive: s.alive, score: s.score, color: s.color, seg: s.seg.flatMap(p => [p.x, p.y]) })),
      food: this.food.flatMap(f => [f.x, f.y]),
    };
  }
}
