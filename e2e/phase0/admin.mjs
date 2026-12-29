// Emulator admin access over REST. Bypasses Security Rules: seeding and verification only.
// The emulator starts empty on every run and each scenario uses its own document IDs,
// so nothing is wiped between scenarios (wiping while the app listens fails with 499).
import { FIRESTORE_REST, HOST, PORTS } from './config.mjs';

const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

const toValue = (v) => {
  if (v === null || v === undefined) return { nullValue: null };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (v.$ts) return { timestampValue: v.$ts };
  if (v.$server) return { timestampValue: new Date().toISOString() };
  if (v.$delete) throw new Error('$delete is only valid in client updates');
  return { mapValue: { fields: toFields(v) } };
};
const toFields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toValue(v)]));

const fromValue = (v) => {
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields ?? {});
  if ('integerValue' in v) return Number(v.integerValue);
  return Object.values(v)[0];
};
const fromFields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromValue(v)]));

async function call(url, init) {
  const res = await fetch(url, init);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`emulator ${init?.method ?? 'GET'} ${url}: ${res.status} ${await res.text()}`);
  return res.json();
}

// Replaces the whole document.
export const adminSet = (path, data) =>
  call(`${FIRESTORE_REST}/${path}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: toFields(data) }) });

export async function adminGet(path) {
  const doc = await call(`${FIRESTORE_REST}/${path}`, { headers: owner });
  return doc?.fields ? fromFields(doc.fields) : null;
}

// Creates (or signs in) an email/password user in the Auth emulator.
export async function user(name) {
  const email = `${name}@example.test`;
  const password = 'phase0-password';
  const base = `http://${HOST}:${PORTS.auth}/identitytoolkit.googleapis.com/v1/accounts:`;
  const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) };
  let r = await (await fetch(base + 'signUp?key=fake', init)).json();
  if (!r.localId) r = await (await fetch(base + 'signInWithPassword?key=fake', init)).json();
  if (!r.localId) throw new Error('auth emulator: ' + JSON.stringify(r));
  return { name, email, password, uid: r.localId };
}
