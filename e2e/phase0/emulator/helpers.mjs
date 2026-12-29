// JS SDK clients for the S1 conflict tests. Conflict resolution happens on the server,
// so the Firestore emulator with the JS SDK is enough; native behavior is tested on devices.
import { initializeApp, deleteApp } from 'firebase/app';
import * as fs from 'firebase/firestore';
import { HOST, PORTS, PROJECT } from '../config.mjs';

fs.setLogLevel(process.env.FSLOG ?? 'silent');

let seq = 0;
export const uniq = (prefix) => `${prefix}-${process.pid}-${Date.now().toString(36)}-${seq++}`;

// Turns model markers into JS SDK values.
export function decode(v) {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === 'object') {
    if (v.$server) return fs.serverTimestamp();
    if (v.$delete) return fs.deleteField();
    if (v.$ts) return fs.Timestamp.fromDate(new Date(v.$ts));
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
  }
  return v;
}

// The JS SDK can assert when writes are issued while the write stream is still opening;
// a short pause after network toggles avoids it.
const settle = () => new Promise((r) => setTimeout(r, 60));

// One client per simulated phone.
export function device(uid) {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, uniq(uid));
  const db = fs.initializeFirestore(app, {});
  fs.connectFirestoreEmulator(db, HOST, PORTS.firestore, { mockUserToken: { sub: uid, user_id: uid } });
  const writes = [];
  const track = (p) => {
    const entry = { status: 'pending', code: null };
    entry.done = p.then(() => { entry.status = 'ok'; }, (e) => { entry.status = 'rejected'; entry.code = e.code; });
    writes.push(entry);
    return entry;
  };
  return {
    uid,
    db,
    load: (path) => fs.getDocFromServer(fs.doc(db, path)),
    offline: async () => { await fs.disableNetwork(db); await settle(); },
    update: (path, data) => track(fs.updateDoc(fs.doc(db, path), decode(data))),
    set: (path, data) => track(fs.setDoc(fs.doc(db, path), decode(data))),
    // Reconnects and waits until the server has answered every queued write.
    async sync() {
      await fs.enableNetwork(db);
      await settle();
      await Promise.all(writes.map((w) => w.done));
      return writes.map(({ status, code }) => ({ status, code }));
    },
    close: async () => { await fs.terminate(db); await deleteApp(app); },
  };
}
