// Phase 0 test harness. Metro serves this in place of the real App only when the
// runner starts it with IRILIA_E2E_HARNESS=1 (see metro.config.js).
// It polls the runner's command server and runs Firestore commands against the
// Firebase emulators through a named app on a demo project.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { getApp, getApps, initializeApp } from '@react-native-firebase/app';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut } from '@react-native-firebase/auth';
import * as F from '@react-native-firebase/firestore';

// Must match e2e/phase0/config.mjs.
const SERVER = 'http://127.0.0.1:8290';
const AUTH_EMULATOR = 'http://127.0.0.1:9299';
const PROJECT = 'demo-irilia';

type Cmd = { id: number; op: string; app: string; [key: string]: any };

const connected = new Set<string>();
const listeners: Record<string, () => void> = {};

const post = (path: string, body: object) =>
  fetch(SERVER + path, { method: 'POST', body: JSON.stringify(body) }).catch(() => undefined);

// Events are posted in order so the runner sees them as they happened.
let chain: Promise<unknown> = Promise.resolve();
const emit = (type: string, data: object) => {
  const t = Date.now();
  chain = chain.then(() => post('/event', { type, t, ...data }));
};
const errInfo = (e: any) => ({ code: e?.code ?? null, message: String(e?.message ?? e).slice(0, 300) });

async function init(name: string, port: number) {
  if (!getApps().some((a) => a.name === name)) {
    await initializeApp(
      {
        apiKey: 'AIzaSyFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
        appId: '1:123456789012:ios:abcdef0123456789',
        projectId: PROJECT,
        messagingSenderId: '123456789012',
        storageBucket: `${PROJECT}.appspot.com`,
        databaseURL: `https://${PROJECT}.firebaseio.com`,
      },
      name,
    );
  }
  const app = getApp(name);
  if (app.options.projectId !== PROJECT) throw new Error('refusing non-demo project');
  if (!connected.has('auth:' + name)) {
    connectAuthEmulator(getAuth(app), AUTH_EMULATOR);
    connected.add('auth:' + name);
  }
  if (!connected.has('fs:' + name)) {
    F.connectFirestoreEmulator(F.getFirestore(app), '127.0.0.1', port);
    connected.add('fs:' + name);
  }
}

const db = (c: Cmd) => F.getFirestore(getApp(c.app));
const auth = (c: Cmd) => getAuth(getApp(c.app));

// Model markers (see e2e/phase0/model.mjs) to SDK values.
function decode(v: any): any {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === 'object') {
    if (v.$ts) return F.Timestamp.fromDate(new Date(v.$ts));
    if (v.$server) return F.serverTimestamp();
    if (v.$delete) return F.deleteField();
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
  }
  return v;
}
function encode(v: any): any {
  if (v instanceof F.Timestamp) return { $ts: v.toDate().toISOString() };
  if (Array.isArray(v)) return v.map(encode);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]));
  return v;
}

const isDocPath = (p: string) => p.split('/').length % 2 === 0;
function buildQuery(c: Cmd) {
  const constraints = (c.where ?? []).map((w: any[]) => F.where(w[0], w[1], decode(w[2])));
  return F.query(F.collection(db(c), c.path), ...constraints);
}
const docSnap = (s: any) => ({
  id: s.id,
  exists: typeof s.exists === 'function' ? s.exists() : s.exists,
  data: encode(s.data() ?? null),
  fromCache: s.metadata.fromCache,
  pending: s.metadata.hasPendingWrites,
});
const querySnap = (s: any) => ({
  fromCache: s.metadata.fromCache,
  pending: s.metadata.hasPendingWrites,
  docs: s.docs.map(docSnap),
});

// Reports how a promise settles without blocking the command loop (offline writes never settle).
function track(tag: string, kind: string, p: Promise<unknown>) {
  emit(kind + 'Started', { tag });
  p.then(
    () => emit(kind + 'Settled', { tag, ok: true }),
    (e) => emit(kind + 'Settled', { tag, ok: false, ...errInfo(e) }),
  );
}

async function run(c: Cmd): Promise<unknown> {
  switch (c.op) {
    case 'ping':
      return {};
    case 'init':
      await init(c.app, c.port);
      return { apps: getApps().map((a) => a.name) };
    case 'signIn':
      return { uid: (await signInWithEmailAndPassword(auth(c), c.email, c.password)).user.uid };
    case 'signOut':
      await signOut(auth(c));
      return {};
    case 'currentUser':
      return { uid: auth(c).currentUser?.uid ?? null };
    case 'write':
      // [{ kind: 'set' | 'update', path, data, tag }], issued back to back.
      for (const w of c.writes) {
        const ref = F.doc(db(c), w.path);
        track(w.tag, 'write', w.kind === 'set' ? F.setDoc(ref, decode(w.data)) : F.updateDoc(ref, decode(w.data)));
      }
      return {};
    case 'disableNetwork':
      await F.disableNetwork(db(c));
      return {};
    case 'enableNetwork':
      await F.enableNetwork(db(c));
      return {};
    case 'waitForPendingWrites':
      track(c.tag, 'wait', F.waitForPendingWrites(db(c)));
      return {};
    case 'read': {
      const doc = isDocPath(c.path);
      const get: any = doc
        ? { cache: F.getDocFromCache, server: F.getDocFromServer, default: F.getDoc }
        : { cache: F.getDocsFromCache, server: F.getDocsFromServer, default: F.getDocs };
      const s = await get[c.source ?? 'cache'](doc ? F.doc(db(c), c.path) : buildQuery(c));
      return doc ? docSnap(s) : querySnap(s);
    }
    case 'subscribe': {
      const doc = isDocPath(c.path);
      const target: any = doc ? F.doc(db(c), c.path) : buildQuery(c);
      listeners[c.sub]?.();
      listeners[c.sub] = F.onSnapshot(
        target,
        { includeMetadataChanges: true },
        (s: any) => emit('snapshot', { sub: c.sub, ...(doc ? docSnap(s) : querySnap(s)) }),
        (e: any) => emit('listenerError', { sub: c.sub, ...errInfo(e) }),
      );
      return {};
    }
    case 'unsubscribe':
      listeners[c.sub]?.();
      delete listeners[c.sub];
      return {};
    case 'terminate':
      await F.terminate(db(c));
      connected.delete('fs:' + c.app);
      return {};
    case 'clearPersistence':
      await F.clearPersistence(db(c));
      return {};
    default:
      throw new Error('unknown op ' + c.op);
  }
}

export default function App() {
  const [last, setLast] = useState('idle');
  useEffect(() => {
    let alive = true;
    (async () => {
      emit('boot', {});
      while (alive) {
        try {
          const c: Cmd = await (await fetch(SERVER + '/poll')).json();
          if (!c.op) continue;
          setLast(c.op);
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            const value = await Promise.race([
              run(c),
              new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('harness-timeout')), 20000); }),
            ]);
            await post('/result', { id: c.id, ok: true, value });
          } catch (e) {
            await post('/result', { id: c.id, ok: false, error: errInfo(e) });
          } finally {
            clearTimeout(timer);
          }
        } catch {
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    })();
    return () => { alive = false; };
  }, []);
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
      <Text style={{ color: '#000' }}>Phase 0 harness: {last}</Text>
    </View>
  );
}
