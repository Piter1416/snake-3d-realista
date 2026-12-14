// Capa de red del cliente: conexión WebSocket, envío de inputs y suscripción a mensajes.
// El cliente solo envía giros (izquierda/derecha) con timestamp; el servidor es la autoridad.
const DEFAULT_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8080';

export class NetworkManager {
  constructor() {
    this.ws = null; this.id = null; this.handlers = new Set(); this.statusHandlers = new Set();
    this.latency = 0;
  }

  get connected() { return !!this.ws && this.ws.readyState === WebSocket.OPEN; }

  /** Conecta y resuelve cuando el servidor responde con 'hello'. */
  connect(url = DEFAULT_URL) {
    this.close();
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(url); } catch (e) { reject(e); return; }
      this.ws = ws;
      const timeout = setTimeout(() => { ws.close(); reject(new Error('Tiempo de espera agotado')); }, 5000);
      ws.onmessage = ev => {
        let msg; try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.t === 'hello') { this.id = msg.id; clearTimeout(timeout); this._status('open'); resolve(msg); }
        if (msg.t === 'pong') this.latency = Date.now() - msg.ts;
        this.handlers.forEach(h => h(msg));
      };
      ws.onerror = () => { clearTimeout(timeout); reject(new Error('No se pudo conectar al servidor')); };
      ws.onclose = () => { clearTimeout(timeout); this.id = null; this._status('closed'); };
    });
  }

  close() { if (this.ws) { this.ws.onclose = null; this.ws.close(); this.ws = null; this._status('closed'); } }

  send(obj) { if (this.connected) this.ws.send(JSON.stringify(obj)); }

  /** Suscribe un callback a los mensajes del servidor. Devuelve la función para cancelar. */
  onMessage(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  onStatus(fn) { this.statusHandlers.add(fn); return () => this.statusHandlers.delete(fn); }
  _status(s) { this.statusHandlers.forEach(h => h(s)); }

  createRoom(name, skin = 0) { this.send({ t: 'create', name, skin }); }
  joinRoom(code, name, skin = 0) { this.send({ t: 'join', code, name, skin }); }
  requestRanking() { this.send({ t: 'ranking' }); }
  startGame() { this.send({ t: 'start' }); }
  leaveRoom() { this.send({ t: 'leave' }); }
  /** dir: -1 izquierda, 1 derecha */
  sendInput(dir) { this.send({ t: 'input', dir, ts: Date.now() }); }
  ping() { this.send({ t: 'ping', ts: Date.now() }); }
}

export const network = new NetworkManager();
