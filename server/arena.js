// Arena masiva: mundo grande y persistente donde entran y salen jugadores en cualquier momento.
// - Colisiones O(1) con un mapa de ocupación (celda -> id de serpiente).
// - Interés espacial: cada cliente solo recibe las serpientes/comida cercanas a su cabeza.
// - Ranking en vivo (top 10) + ranking diario/histórico persistido en disco.
// - Bots para que la arena nunca esté vacía; se retiran a medida que entran humanos.
export const ARENA_TICK_MS = 120;
export const VIEW_R = 26;                 // radio de interés (celdas) que recibe cada cliente
const MAX_SEG_SENT = 140;                 // máx. segmentos que se envían por serpiente (la cola lejana no se dibuja)
const SKINS = 10;

const BOT_NAMES = ['Mamba', 'Nagini', 'Kaa', 'Ouroboros', 'Viper', 'Sidewinder', 'Anaconda', 'Basilisk', 'Cobra', 'Boa', 'Rattler', 'Jormungandr',
  'Python', 'Naja', 'Taipan', 'Medusa', 'Apophis', 'Quetzal', 'Wadjet', 'Serpiente'];

export class Arena {
  /** size: lado del mundo en celdas; capacity: jugadores humanos máximos por instancia. */
  constructor({ size = 140, capacity = 120, botsMin = 18, name = 'Arena' } = {}) {
    this.size = size; this.capacity = capacity; this.botsMin = botsMin; this.name = name;
    this.snakes = new Map();              // id -> serpiente
    this.occ = new Map();                 // key(y*size+x) -> id de serpiente (cuerpo)
    this.food = new Map();                // key -> { x, y, v }
    this.tick = 0; this.nextBot = -1;
    this.maxFood = Math.floor(size * size / 28);
    for (let i = 0; i < this.maxFood; i++) this.addFood();
  }

  key(x, y) { return y * this.size + x; }
  get humans() { let n = 0; for (const s of this.snakes.values()) if (!s.bot) n++; return n; }
  get full() { return this.humans >= this.capacity; }

  addFood(x, y, v = 1) {
    if (x === undefined) { x = (Math.random() * this.size) | 0; y = (Math.random() * this.size) | 0; }
    const k = this.key(x, y);
    if (this.occ.has(k) || this.food.has(k)) return;
    this.food.set(k, { x, y, v });
  }

  /** Crea (o reaparece) una serpiente en un punto libre lejos de otras. */
  spawn(id, name, skin, bot = false) {
    const s = this.size, m = 6;
    let x = 0, y = 0;
    for (let t = 0; t < 60; t++) {
      x = m + ((Math.random() * (s - 2 * m)) | 0); y = m + ((Math.random() * (s - 2 * m)) | 0);
      if (this.areaFree(x, y, 5)) break;
    }
    const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    const dir = dirs[(Math.random() * 4) | 0];
    const sn = {
      id, name, skin: skin | 0, bot, alive: true, dir: { ...dir }, nextDir: { ...dir }, score: 0, kills: 0, best: 0,
      seg: [{ x, y }, { x: x - dir.x, y: y - dir.y }, { x: x - dir.x * 2, y: y - dir.y * 2 }], grow: 0, born: this.tick,
      turnCd: 0, queue: [],
    };
    for (const p of sn.seg) this.occ.set(this.key(p.x, p.y), id);
    this.snakes.set(id, sn);
    return sn;
  }

  areaFree(cx, cy, r) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (this.occ.has(this.key(x, y))) return false;
    return true;
  }

  addPlayer(id, name, skin) { return this.spawn(id, name, skin, false); }
  respawn(id) { const o = this.snakes.get(id); if (o && !o.alive) { this.snakes.delete(id); return this.spawn(id, o.name, o.skin, false); } return o; }
  removePlayer(id) { const s = this.snakes.get(id); if (s) { this.kill(s, null); this.snakes.delete(id); } }

  /** Giro tipo tanque: -1 izquierda, 1 derecha (sobre el rumbo pendiente, sin inversión de 180°). */
  input(id, delta) {
    const s = this.snakes.get(id);
    if (!s || !s.alive || (delta !== -1 && delta !== 1)) return;
    if (s.queue.length >= 2) return;
    const d = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;   // el giro se calcula sobre el último rumbo pendiente
    s.queue.push(delta === -1 ? { x: d.y, y: -d.x } : { x: -d.y, y: d.x });
  }

  kill(s, killer) {
    if (!s.alive) return;
    s.alive = false;
    if (killer && killer !== s) killer.kills++;
    // El cuerpo se convierte en comida (cuanto más larga, más valor por celda)
    const v = Math.max(1, Math.floor(s.seg.length / 12));
    s.seg.forEach((p, i) => {
      this.occ.delete(this.key(p.x, p.y));
      if (i % 2 === 0 && p.x >= 0 && p.y >= 0 && p.x < this.size && p.y < this.size) this.addFoodForce(p.x, p.y, v);
    });
    s.seg = [];
    s.diedAt = this.tick;
  }
  addFoodForce(x, y, v) { const k = this.key(x, y); if (!this.occ.has(k)) this.food.set(k, { x, y, v }); }

  /** IA sencilla de bot: va hacia la comida cercana y esquiva paredes/cuerpos. */
  botThink(s) {
    if (s.turnCd-- > 0) return;
    const h = s.seg[0], d = s.dir;
    const ahead = n => ({ x: h.x + d.x * n, y: h.y + d.y * n });
    const blocked = (x, y) => x < 1 || y < 1 || x >= this.size - 1 || y >= this.size - 1 || this.occ.has(this.key(x, y));
    const a1 = ahead(1), a2 = ahead(2);
    if (blocked(a1.x, a1.y) || blocked(a2.x, a2.y)) {
      const L = { x: d.y, y: -d.x }, R = { x: -d.y, y: d.x };
      const freeL = !blocked(h.x + L.x, h.y + L.y) && !blocked(h.x + L.x * 2, h.y + L.y * 2);
      const freeR = !blocked(h.x + R.x, h.y + R.y) && !blocked(h.x + R.x * 2, h.y + R.y * 2);
      if (freeL && (!freeR || Math.random() < 0.5)) this.input(s.id, -1); else if (freeR) this.input(s.id, 1); else this.input(s.id, Math.random() < 0.5 ? -1 : 1);
      s.turnCd = 1; return;
    }
    // Busca comida a menos de 8 celdas
    let best = null, bd = 64;
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const f = this.food.get(this.key(h.x + dx, h.y + dy));
      if (f && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = { dx, dy }; }
    }
    if (best) {
      const cross = d.x * best.dy - d.y * best.dx, dot = d.x * best.dx + d.y * best.dy;
      if (dot < 0 || Math.abs(cross) > 0) { const t = cross > 0 ? 1 : -1; const nd = t === -1 ? { x: d.y, y: -d.x } : { x: -d.y, y: d.x }; if (!blocked(h.x + nd.x, h.y + nd.y) && (dot < 0 || Math.abs(cross) >= Math.abs(dot) * 0.5 || Math.random() < 0.3)) { this.input(s.id, t); s.turnCd = 2; } }
    } else if (Math.random() < 0.03) { this.input(s.id, Math.random() < 0.5 ? -1 : 1); s.turnCd = 3; }
  }

  step() {
    this.tick++;
    // Bots: mantiene un mínimo que baja cuando hay muchos humanos
    const bots = [...this.snakes.values()].filter(s => s.bot);
    const want = Math.max(4, this.botsMin - Math.floor(this.humans / 3));
    if (bots.length < want) this.spawn(this.nextBot--, BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)] + '·bot', Math.floor(Math.random() * SKINS), true);
    else if (bots.length > want + 2) this.removePlayer(bots[0].id);

    const moves = [];
    for (const s of this.snakes.values()) {
      if (!s.alive) {
        if (s.bot && this.tick - s.diedAt > 20) this.snakes.delete(s.id);
        continue;
      }
      if (s.bot) this.botThink(s);
      if (s.queue.length) s.nextDir = s.queue.shift();
      s.dir = { ...s.nextDir };
      moves.push({ s, x: s.seg[0].x + s.dir.x, y: s.seg[0].y + s.dir.y });
    }
    // Cabezas que chocan entre sí (misma celda): mueren ambas
    const headCell = new Map(), dead = new Map();
    for (const m of moves) {
      const k = this.key(m.x, m.y);
      if (headCell.has(k)) { dead.set(m.s, headCell.get(k).s); dead.set(headCell.get(k).s, m.s); } else headCell.set(k, m);
    }
    for (const m of moves) {
      if (dead.has(m.s)) continue;
      const { s, x, y } = m;
      if (x < 0 || y < 0 || x >= this.size || y >= this.size) { dead.set(s, null); continue; }
      const k = this.key(x, y), owner = this.occ.get(k);
      if (owner !== undefined) {
        const o = this.snakes.get(owner);
        const tailFree = o && o.alive && o.seg.length > 0 && o.grow <= 0 && o.seg[o.seg.length - 1].x === x && o.seg[o.seg.length - 1].y === y && owner !== s.id;
        // La celda de la cola ajena se libera este tick (la otra serpiente avanza), salvo que crezca
        if (!tailFree) dead.set(s, o === s ? null : o);
      }
    }
    for (const [s, killer] of dead) this.kill(s, killer);
    // Avance
    for (const m of moves) {
      const s = m.s;
      if (!s.alive) continue;
      const tail = s.seg[s.seg.length - 1];
      s.seg.unshift({ x: m.x, y: m.y });
      this.occ.set(this.key(m.x, m.y), s.id);
      const k = this.key(m.x, m.y), f = this.food.get(k);
      if (f) { this.food.delete(k); s.grow += f.v; s.score += f.v; }
      if (s.grow > 0) s.grow--;
      else { s.seg.pop(); if (this.occ.get(this.key(tail.x, tail.y)) === s.id && !(tail.x === m.x && tail.y === m.y)) this.occ.delete(this.key(tail.x, tail.y)); }
      if (s.seg.length > s.best) s.best = s.seg.length;
    }
    // Reposición de comida
    for (let i = 0; i < 6 && this.food.size < this.maxFood; i++) this.addFood();
  }

  /** Ranking vivo: top N por puntuación (humanos y bots). */
  leaderboard(n = 10) {
    return [...this.snakes.values()].filter(s => s.alive).sort((a, b) => b.score - a.score).slice(0, n)
      .map(s => ({ id: s.id, name: s.name, score: s.score, len: s.seg.length, bot: s.bot, skin: s.skin }));
  }

  /** Snapshot personalizado para un jugador: solo lo que está en su radio de interés. */
  snapshotFor(id) {
    const me = this.snakes.get(id);
    const out = { t: 'asnap', tick: this.tick, tickMs: ARENA_TICK_MS, size: this.size, snakes: [], food: [] };
    if (!me) return out;
    const cx = me.alive ? me.seg[0].x : (me.lastX ?? this.size / 2), cy = me.alive ? me.seg[0].y : (me.lastY ?? this.size / 2);
    if (me.alive) { me.lastX = cx; me.lastY = cy; }
    const R = VIEW_R;
    for (const s of this.snakes.values()) {
      if (!s.alive) continue;
      const h = s.seg[0];
      // Se envía si la cabeza o cualquier punto del tramo inicial entra en el radio
      let near = Math.abs(h.x - cx) <= R + 10 && Math.abs(h.y - cy) <= R + 10;
      if (!near) {
        for (let i = 4; i < s.seg.length; i += 4) if (Math.abs(s.seg[i].x - cx) <= R && Math.abs(s.seg[i].y - cy) <= R) { near = true; break; }
      }
      if (!near && s.id !== id) continue;
      const seg = [], n = Math.min(s.seg.length, MAX_SEG_SENT);
      for (let i = 0; i < n; i++) seg.push(s.seg[i].x, s.seg[i].y);
      out.snakes.push({ id: s.id, n: s.name, k: s.skin, sc: s.score, len: s.seg.length, seg });
    }
    for (let y = Math.max(0, cy - R); y <= Math.min(this.size - 1, cy + R); y++) {
      for (let x = Math.max(0, cx - R); x <= Math.min(this.size - 1, cx + R); x++) {
        const f = this.food.get(this.key(x, y));
        if (f) out.food.push(x, y, f.v);
      }
    }
    out.me = { alive: me.alive, score: me.score, len: me.seg.length, kills: me.kills };
    return out;
  }
}
