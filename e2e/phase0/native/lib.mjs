// Scenario helpers: talk to the harness app, control the phone, record checks.
import { PORTS } from '../config.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const APP = 'phase0'; // named Firebase app inside the harness

export function createHarness(server, device) {
  async function cmd(op, args = {}, { soft = false, timeout = 30000 } = {}) {
    const r = await server.send({ op, app: APP, port: PORTS.deviceFirestore, ...args }, timeout);
    if (r.ok) return r.value;
    if (soft) return { error: r.error };
    throw new Error(`${op}: ${JSON.stringify(r.error)}`);
  }

  async function waitEvent(since, pred, timeout = 30000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const e = server.events(since).find(pred);
      if (e) return e;
      await sleep(100);
    }
    return null;
  }

  async function launch() {
    const since = server.seq();
    await device.launch();
    // The first launch builds the JS bundle in Metro, which can take a while.
    if (!(await waitEvent(since, (e) => e.type === 'boot', 180000))) throw new Error('harness did not start');
    await cmd('init');
  }
  async function kill() {
    await device.kill();
    server.flush();
    await sleep(500);
  }

  return {
    cmd,
    waitEvent,
    seq: () => server.seq(),
    events: (since) => server.events(since),
    online: () => server.setOnline(true),
    offline: () => server.setOnline(false),
    launch,
    kill,
    relaunch: async () => { await kill(); await launch(); },
    // Fresh install with the network on, then start the app.
    fresh: async () => { await kill(); await device.fresh(); server.setOnline(true); await launch(); },
    signIn: (u, app = APP) => cmd('signIn', { app, email: u.email, password: u.password }),
    write: (writes, app = APP) => cmd('write', { app, writes }),
    subscribe: (sub, path, where, app = APP) => cmd('subscribe', { app, sub, path, where }),
    unsubscribe: (sub, app = APP) => cmd('unsubscribe', { app, sub }),
    read: (path, { source = 'cache', where, app = APP } = {}) => cmd('read', { app, path, source, where }, { soft: true }),
    // Last snapshot of a subscription after `since`, optionally the first matching pred.
    snapshots: (since, sub) => server.events(since).filter((e) => e.type === 'snapshot' && e.sub === sub),
    // Resolves 'nothing pending' if waitForPendingWrites settles within ms.
    async pendingProbe(tag, ms = 3000, app = APP) {
      const since = server.seq();
      await cmd('waitForPendingWrites', { app, tag });
      const e = await waitEvent(since, (x) => x.type === 'waitSettled' && x.tag === tag, ms);
      return e ? 'settled' : 'pending';
    },
    settled: (since, tag) => server.events(since).find((e) => e.type === 'writeSettled' && e.tag === tag) ?? null,
  };
}

// Collects pass/fail results per acceptance criterion.
export function createChecks() {
  const results = [];
  const check = (id, description, ok, evidence = '') => {
    results.push({ id, description, ok: !!ok, evidence: typeof evidence === 'string' ? evidence : JSON.stringify(evidence) });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${description}${evidence ? '\n     ' + (typeof evidence === 'string' ? evidence : JSON.stringify(evidence)) : ''}`);
  };
  const note = (id, text) => {
    results.push({ id, description: text, ok: null, evidence: '' });
    console.log(`NOTE ${id} ${text}`);
  };
  return { check, note, results };
}
