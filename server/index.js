// Servidor WebSocket: salas con código de 6 caracteres, simulación a tick fijo y snapshots a ~15 Hz.
import { WebSocketServer } from 'ws';
import { Game, TICK_MS } from './game.js';

const PORT = parseInt(process.env.PORT || '8080', 10);
const SNAP_MS = 66;                       // ~15 Hz
const MAX_PLAYERS = 4;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const rooms = new Map();                  // code -> Room
let nextId = 1;

class Room {
  constructor(code, hostId) {
    this.code = code; this.hostId = hostId;
    this.players = new Map();             // id -> { id, name, ws }
    this.game = new Game();
    this.timer = null; this.lastTick = 0;
  }
  send(msg, except) {
    const raw = JSON.stringify(msg);
    for (const p of this.players.values()) if (p.id !== except && p.ws.readyState === 1) p.ws.send(raw);
  }
  info() {
    return { t: 'room', code: this.code, host: this.hostId, started: this.game.running,
      players: [...this.players.values()].map(p => ({ id: p.id, name: p.name })) };
  }
  start() {
    if (this.timer) return;
    this.game.start([...this.players.keys()]);
    this.lastTick = Date.now();
    this.send({ t: 'start', grid: this.game.snapshot(0).grid });
    this.timer = setInterval(() => {
      const now = Date.now();
      while (now - this.lastTick >= TICK_MS) {
        this.lastTick += TICK_MS;
        if (this.game.step()) { this.finish(); return; }
      }
      this.send(this.game.snapshot(now - this.lastTick));
    }, SNAP_MS);
  }
  finish() {
    clearInterval(this.timer); this.timer = null;
    this.send(this.game.snapshot(0));
    const scores = [...this.game.snakes.values()].map(s => ({ id: s.id, score: s.score, alive: s.alive }));
    this.send({ t: 'end', scores });
    this.send(this.info());
  }
  remove(id) {
    this.players.delete(id);
    if (this.game.snakes.get(id)) this.game.snakes.get(id).alive = false;
    if (this.players.size === 0) { clearInterval(this.timer); rooms.delete(this.code); return; }
    if (this.hostId === id) this.hostId = this.players.keys().next().value;
    this.send(this.info());
  }
}

function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
}

const cleanName = n => String(n || 'Jugador').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 16) || 'Jugador';

const wss = new WebSocketServer({ port: PORT, maxPayload: 2048 });

wss.on('connection', ws => {
  const id = nextId++;
  let room = null;
  const err = msg => ws.send(JSON.stringify({ t: 'error', msg }));
  ws.send(JSON.stringify({ t: 'hello', id }));

  ws.on('message', data => {
    let m;
    try { m = JSON.parse(data.toString()); } catch { return err('JSON inválido'); }
    switch (m.t) {
      case 'create': {
        if (room) return err('Ya estás en una sala');
        room = new Room(newCode(), id); rooms.set(room.code, room);
        room.players.set(id, { id, name: cleanName(m.name), ws });
        room.send(room.info());
        break;
      }
      case 'join': {
        if (room) return err('Ya estás en una sala');
        const r = rooms.get(String(m.code || '').toUpperCase());
        if (!r) return err('Sala no encontrada');
        if (r.game.running) return err('La partida ya empezó');
        if (r.players.size >= MAX_PLAYERS) return err('Sala llena');
        room = r; room.players.set(id, { id, name: cleanName(m.name), ws });
        room.send(room.info());
        break;
      }
      case 'start': {
        if (!room || room.hostId !== id) return err('Solo el anfitrión puede iniciar');
        room.start();
        break;
      }
      case 'input': {
        if (room) room.game.input(id, m.dir);   // m.ts se acepta para futura compensación de latencia
        break;
      }
      case 'leave': {
        if (room) { room.remove(id); room = null; }
        break;
      }
      case 'ping': ws.send(JSON.stringify({ t: 'pong', ts: m.ts })); break;
      default: err('Mensaje desconocido');
    }
  });

  ws.on('close', () => { if (room) room.remove(id); });
});

console.log(`Servidor Serpentia escuchando en ws://localhost:${PORT}`);
