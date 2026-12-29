// Command server the harness app polls, plus a cuttable TCP proxy in front of the
// Firestore emulator so a scenario can take the phone offline without touching the device.
import http from 'node:http';
import net from 'node:net';
import { HOST, PORTS } from '../config.mjs';

export function startServer() {
  const queue = [];
  const pending = new Map(); // command id -> { resolve }
  const events = [];
  let waiting = null; // the harness's open /poll response
  let nextId = 1;
  let seq = 0;

  const deliver = () => {
    if (waiting && queue.length) {
      const res = waiting;
      waiting = null;
      res.end(JSON.stringify(queue.shift()));
    }
  };

  const commands = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const url = new URL(req.url, 'http://x');
      const b = body ? JSON.parse(body) : {};
      switch (url.pathname) {
        case '/poll': {
          waiting?.end('{}');
          waiting = res;
          const timer = setTimeout(() => { if (waiting === res) { waiting = null; res.end('{}'); } }, 10000);
          res.on('close', () => { clearTimeout(timer); if (waiting === res) waiting = null; });
          return deliver();
        }
        case '/result':
          pending.get(b.id)?.resolve(b);
          pending.delete(b.id);
          return res.end('{}');
        case '/event':
          events.push({ seq: ++seq, ...b });
          return res.end('{}');
        default:
          res.statusCode = 404;
          return res.end();
      }
    });
  });

  // Firestore emulator proxy. Cutting it drops open connections and refuses new ones.
  const proxy = { cut: false, sockets: new Set() };
  const firestoreProxy = net.createServer((client) => {
    if (proxy.cut) return client.destroy();
    const upstream = net.connect(PORTS.firestore, HOST);
    for (const s of [client, upstream]) {
      proxy.sockets.add(s);
      s.on('error', () => {});
      s.on('close', () => { proxy.sockets.delete(s); client.destroy(); upstream.destroy(); });
    }
    client.pipe(upstream);
    upstream.pipe(client);
  });

  const listen = (server, port) => new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, resolve);
  });

  return {
    ready: Promise.all([listen(commands, PORTS.commands), listen(firestoreProxy, PORTS.deviceFirestore)]),
    // Sends a command and resolves with the harness reply ({ ok, value | error }).
    send(cmd, timeout) {
      const id = nextId++;
      queue.push({ ...cmd, id });
      deliver();
      return new Promise((resolve) => {
        const timer = setTimeout(() => { pending.delete(id); resolve({ ok: false, error: { code: 'no-reply', message: `${cmd.op}: no reply in ${timeout}ms` } }); }, timeout);
        pending.set(id, { resolve: (r) => { clearTimeout(timer); resolve(r); } });
      });
    },
    // Drops commands the app can no longer answer (after it is killed).
    flush() {
      queue.length = 0;
      for (const [id, p] of pending) p.resolve({ ok: false, error: { code: 'app-killed', message: 'app killed' } });
      pending.clear();
    },
    events: (since = 0) => events.filter((e) => e.seq > since),
    seq: () => seq,
    setOnline(online) {
      proxy.cut = !online;
      if (proxy.cut) for (const s of proxy.sockets) s.destroy();
    },
    close() {
      waiting?.end('{}');
      commands.closeAllConnections();
      for (const s of proxy.sockets) s.destroy();
      return Promise.all([commands, firestoreProxy].map((s) => new Promise((r) => s.close(r))));
    },
  };
}
