import { EventEmitter } from 'node:events';

const pingInterval = 25_000;
const pingTimeout = 20_000;
const maxPayload = 64 * 1024;

// Engine.IO v4, WebSocket transport. Socket.IO itself still owns events and ACKs.
class Connection extends EventEmitter {
  id = crypto.randomUUID();
  protocol = 4;
  readyState = 'open';
  transport = { name: 'websocket', writable: true };

  constructor(websocket, request) {
    super();
    this.websocket = websocket;
    const url = new URL(request.url);
    this.remoteAddress = request.headers.get('CF-Connecting-IP') ?? undefined;
    this.request = {
      headers: Object.fromEntries(request.headers),
      url: url.pathname + url.search,
      connection: { encrypted: url.protocol === 'https:' },
      _query: Object.fromEntries(url.searchParams),
    };
    websocket.binaryType = 'arraybuffer';
    websocket.addEventListener('message', ({ data }) => this.receive(data));
    websocket.addEventListener('close', () => this.close('transport close'));
    websocket.addEventListener('error', () => this.close('transport error'));
    websocket.accept();
  }

  start() {
    this.websocket.send(
      `0${JSON.stringify({ sid: this.id, upgrades: [], pingInterval, pingTimeout, maxPayload })}`,
    );
    this.schedulePing();
  }

  schedulePing() {
    this.pingTimer = setTimeout(() => {
      if (this.websocket.readyState !== WebSocket.OPEN) {
        this.close('transport close');
        return;
      }
      try {
        this.websocket.send('2');
      } catch {
        this.close('transport error');
        return;
      }
      this.pongTimer = setTimeout(
        () => this.close('ping timeout'),
        pingTimeout,
      );
    }, pingInterval);
  }

  receive(data) {
    if (typeof data === 'string') {
      if (Buffer.byteLength(data) > maxPayload)
        return this.close('payload too large');
      if (data === '3' && this.pongTimer !== undefined) {
        clearTimeout(this.pongTimer);
        this.pongTimer = undefined;
        this.schedulePing();
      } else if (data[0] === '4') {
        this.emit('data', data.slice(1));
      } else if (data === '1') {
        this.close('transport close');
      } else {
        this.close('parse error');
      }
    } else if (data.byteLength <= maxPayload) {
      this.emit('data', Buffer.from(data));
    } else {
      this.close('payload too large');
    }
  }

  write(data) {
    if (this.readyState !== 'open') return;
    try {
      this.websocket.send(typeof data === 'string' ? `4${data}` : data);
    } catch {
      this.close('transport error');
    }
  }

  close(reason = 'forced close') {
    if (this.readyState === 'closed') return;
    this.readyState = 'closed';
    clearTimeout(this.pingTimer);
    clearTimeout(this.pongTimer);
    if (this.websocket.readyState === WebSocket.OPEN)
      this.websocket.close(1000);
    this.emit('close', reason);
  }
}

export class SocketEngine extends EventEmitter {
  clients = new Set();

  attach(request, allowedOrigins) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (origin && !allowedOrigins.includes(origin)) {
      return new Response('Origin not allowed', { status: 403 });
    }
    if (
      request.method !== 'GET' ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
      url.searchParams.get('EIO') !== '4' ||
      url.searchParams.get('transport') !== 'websocket'
    ) {
      return new Response('Expected an Engine.IO v4 WebSocket', {
        status: 400,
      });
    }

    const [client, server] = Object.values(new WebSocketPair());
    const connection = new Connection(server, request);
    this.clients.add(connection);
    connection.once('close', () => this.clients.delete(connection));
    this.emit('connection', connection);
    connection.start();
    return new Response(null, { status: 101, webSocket: client });
  }

  close() {
    for (const client of this.clients) client.close();
  }
}
