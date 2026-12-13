// Prueba de humo: levanta el servidor, conecta 2 clientes, crea/une sala, inicia y espera snapshots y fin.
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 18080;
const srv = spawn(process.execPath, ['index.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms));
const fail = m => { console.error('FALLO:', m); srv.kill(); process.exit(1); };
await wait(600);

const connect = () => new Promise(res => {
  const ws = new WebSocket(`ws://localhost:${PORT}`), log = [];
  ws.on('message', d => log.push(JSON.parse(d.toString())));
  ws.on('open', () => res({ ws, log, send: o => ws.send(JSON.stringify(o)) }));
});
const last = (c, t) => [...c.log].reverse().find(m => m.t === t);

const a = await connect(), b = await connect();
a.send({ t: 'create', name: 'Ana' }); await wait(150);
const room = last(a, 'room');
if (!room || !/^[A-Z2-9]{6}$/.test(room.code)) fail('código de sala inválido');
b.send({ t: 'join', code: room.code.toLowerCase(), name: 'Beto' }); await wait(150);
if (last(b, 'room')?.players.length !== 2) fail('el segundo jugador no entró');
b.send({ t: 'start' }); await wait(100);
if (!last(b, 'error')) fail('un no-anfitrión pudo iniciar');
a.send({ t: 'start' }); await wait(600);
const snap = last(a, 'snap');
if (!snap || snap.snakes.length !== 2 || snap.food.length < 2) fail('snapshot inválido');
a.send({ t: 'input', dir: 1, ts: Date.now() });
// Sin giros, ambas serpientes chocan contra la pared o entre sí: la partida debe terminar
for (let i = 0; i < 60 && !last(a, 'end'); i++) await wait(200);
if (!last(a, 'end')) fail('la partida no terminó');
const hz = a.log.filter(m => m.t === 'snap').length;
console.log(`OK: sala ${room.code}, ${hz} snapshots recibidos, fin de partida con puntuaciones`, JSON.stringify(last(a, 'end').scores));
srv.kill(); process.exit(0);
