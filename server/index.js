// Servidor WebSocket de Serpentia.
//  · Salas privadas (código de 6 caracteres, hasta 8 amigos, servidor autoritativo).
//  · Arena masiva: instancias ("shards") de 120 jugadores + bots; se crean más al llenarse.
//  · Ranking diario / histórico persistido en server/data/ranking.json.
import { WebSocketServer } from 'ws';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game, TICK_MS } from './game.js';
import { Arena, ARENA_TICK_MS } from './arena.js';

const PORT = parseInt(process.env.PORT || '8080', 10);
const SNAP_MS = 66;                       // snapshots de sala ~15 Hz
const MAX_PLAYERS = 8;
const SHARD_CAP = parseInt(process.env.SHARD_CAP || '120', 10);     // humanos por instancia de arena
const MAX_SHARDS = parseInt(process.env.MAX_SHARDS || '20', 10);    // 20 × 120 = 2400 jugadores por proceso (según hardware)
const PRIZE = process.env.PRIZE_TEXT || 'Título de campeón del día';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const rooms = new Map();                  // code -> Room
let nextId = 1;

// ── Ranking persistente ─────────────────────────────────────────
const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), 'data');
const RANK_FILE = join(DATA_DIR, 'ranking.json');
const today = () => new Date().toISOString().slice(0, 10);
let ranking = { day: today(), daily: [], all: [], champions: [] };
try { if (existsSync(RANK_FILE)) ranking = { ...ranking, ...JSON.parse(readFileSync(RANK_FILE, 'utf8')) }; } catch { /* archivo corrupto: se empieza de cero */ }
let rankDirty = false;

function rotateDay() {
  if (ranking.day === today()) return;
  if (ranking.daily[0]) {
    ranking.champions.unshift({ day: ranking.day, name: ranking.daily[0].name, score: ranking.daily[0].score });
    ranking.champions = ranking.champions.slice(0, 30);
  }
  ranking.day = today(); ranking.daily = []; rankDirty = true;
}
function submitScore(name, score, len) {
  if (!score || score < 5) return;
  rotateDay();
  for (const [list, max] of [[ranking.daily, 50], [ranking.all, 100]]) {
    const e = list.find(x => x.name === name);
    if (e) { if (score > e.score) { e.score = score; e.len = len; } }
    else list.push({ name, score, len });
    list.sort((a, b) => b.score - a.score); list.length = Math.min(list.length, max);
  }
  rankDirty = true;
}
setInterval(() => {
  if (!rankDirty) return;
  rankDirty = false;
  try { mkdirSync(DATA_DIR, { recursive: true }); writeFileSync(RANK_FILE, JSON.stringify(ranking)); } catch (e) { console.error('No se pudo guardar el ranking:', e.message); }
}, 10000);
const rankingMsg = () => { rotateDay(); return { t: 'ranking', prize: PRIZE, day: ranking.day, daily: ranking.daily.slice(0, 20), all: ranking.all.slice(0, 20), champions: ranking.champions.slice(0, 7) }; };

// ── Salas de amigos ─────────────────────────────────────────────
class Room {
  constructor(code, hostId) {
    this.code = code; this.hostId = hostId;
    this.players = new Map();             // id -> { id, name, skin, ws }
    this.game = new Game();
    this.timer = null; this.lastTick = 0;
  }
  send(msg, except) {
    const raw = JSON.stringify(msg);
    for (const p of this.players.values()) if (p.id !== except && p.ws.readyState === 1) p.ws.send(raw);
  }
  info() {
    return { t: 'room', code: this.code, host: this.hostId, started: this.game.running, max: MAX_PLAYERS,
      players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, skin: p.skin })) };
  }
  start() {
    if (this.timer || this.players.size < 1) return;
    this.game.start([...this.players.keys()], this.players);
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
    const scores = [...this.game.snakes.values()].map(s => ({ id: s.id, name: s.name, score: s.score, alive: s.alive }));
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

// ── Arena masiva (instancias) ───────────────────────────────────
const shards = [];                        // { arena, clients:Map(id -> ws), n }
function findShard() {
  let sh = shards.find(s => !s.arena.full);
  if (!sh && shards.length < MAX_SHARDS) {
    sh = { arena: new Arena({ capacity: SHARD_CAP, name: 'Arena ' + (shards.length + 1) }), clients: new Map(), n: shards.length + 1 };
    shards.push(sh);
  }
  return sh;
}
setInterval(() => {
  for (const sh of shards) {
    if (sh.clients.size === 0) continue;       // instancias vacías no gastan CPU
    const a = sh.arena;
    // Ranking: se registra la puntuación de quien muere
    const before = new Map([...a.snakes].filter(([, s]) => s.alive && !s.bot).map(([id, s]) => [id, s]));
    a.step();
    for (const [id, s] of before) if (!s.alive) { submitScore(s.name, s.score, s.best); const w = sh.clients.get(id); if (w?.readyState === 1) w.send(JSON.stringify({ t: 'dead', score: s.score, len: s.best, kills: s.kills })); }
    for (const [id, ws] of sh.clients) if (ws.readyState === 1) ws.send(JSON.stringify(a.snapshotFor(id)));
    if (a.tick % 8 === 0) {
      const lb = JSON.stringify({ t: 'lb', shard: sh.n, players: a.humans, board: a.leaderboard(10) });
      for (const ws of sh.clients.values()) if (ws.readyState === 1) ws.send(lb);
    }
  }
}, ARENA_TICK_MS);

const cleanName = n => String(n || 'Jugador').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 16) || 'Jugador';
const cleanSkin = k => Math.max(0, Math.min(9, parseInt(k, 10) || 0));

const wss = new WebSocketServer({ port: PORT, maxPayload: 2048 });

wss.on('connection', ws => {
  const id = nextId++;
  let room = null, shard = null, msgs = 0, winStart = Date.now();
  const err = msg => ws.send(JSON.stringify({ t: 'error', msg }));
  ws.send(JSON.stringify({ t: 'hello', id }));

  const leaveAll = () => {
    if (room) { room.remove(id); room = null; }
    if (shard) { shard.arena.removePlayer(id); shard.clients.delete(id); shard = null; }
  };

  ws.on('message', data => {
    // Límite de tasa: máx. 40 mensajes por segundo por conexión
    const now = Date.now();
    if (now - winStart > 1000) { winStart = now; msgs = 0; }
    if (++msgs > 40) return;
    let m;
    try { m = JSON.parse(data.toString()); } catch { return err('JSON inválido'); }
    switch (m.t) {
      case 'create': {
        if (room || shard) return err('Ya estás en una partida');
        room = new Room(newCode(), id); rooms.set(room.code, room);
        room.players.set(id, { id, name: cleanName(m.name), skin: cleanSkin(m.skin), ws });
        room.send(room.info());
        break;
      }
      case 'join': {
        if (room || shard) return err('Ya estás en una partida');
        const r = rooms.get(String(m.code || '').toUpperCase());
        if (!r) return err('Sala no encontrada');
        if (r.game.running) return err('La partida ya empezó');
        if (r.players.size >= MAX_PLAYERS) return err('Sala llena');
        room = r; room.players.set(id, { id, name: cleanName(m.name), skin: cleanSkin(m.skin), ws });
        room.send(room.info());
        break;
      }
      case 'start': {
        if (!room || room.hostId !== id) return err('Solo el anfitrión puede iniciar');
        room.start();
        break;
      }
      case 'arena': {
        if (room || shard) return err('Ya estás en una partida');
        const sh = findShard();
        if (!sh) return err('Todas las arenas están llenas, inténtalo en un momento');
        shard = sh; sh.clients.set(id, ws);
        const s = sh.arena.addPlayer(id, cleanName(m.name), cleanSkin(m.skin));
        ws.send(JSON.stringify({ t: 'arena', shard: sh.n, size: sh.arena.size, tickMs: ARENA_TICK_MS, name: s.name }));
        break;
      }
      case 'respawn': { if (shard) shard.arena.respawn(id); break; }
      case 'ranking': ws.send(JSON.stringify(rankingMsg())); break;
      case 'input': {
        if (room) room.game.input(id, m.dir);
        else if (shard) shard.arena.input(id, m.dir);
        break;
      }
      case 'leave': leaveAll(); break;
      case 'ping': ws.send(JSON.stringify({ t: 'pong', ts: m.ts })); break;
      default: err('Mensaje desconocido');
    }
  });

  ws.on('close', () => {
    if (shard) { const s = shard.arena.snakes.get(id); if (s) submitScore(s.name, s.score, s.best); }
    leaveAll();
  });
});

console.log(`Servidor Serpentia escuchando en ws://localhost:${PORT}  (arena: ${SHARD_CAP} jugadores × hasta ${MAX_SHARDS} instancias)`);
export { shards, rooms, submitScore };
