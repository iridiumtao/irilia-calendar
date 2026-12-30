// Runs the Auth and Firestore emulators with our Security Rules and fills them with an empty
// shared calendar, so the UI can be developed without test data in the real project.
//
//   npm run dev:emulators                 (then, in another terminal)
//   EXPO_PUBLIC_USE_EMULATORS=1 npm start
//
// Sign in as mia@example.test or leo@example.test, password "password". Android reaches the
// emulators through `adb reverse` (done here for each connected device). Data is lost on exit.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const projectId = JSON.parse(readFileSync(`${root}google-services.json`, 'utf8')).project_info.project_id;
const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;
const CALENDAR_ID = 'test-cal';
const PASSWORD = 'password';

async function waitFor(url) {
  for (let i = 0; i < 120; i++) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error(`emulator at ${url} did not start`);
}

async function createUser(name, email) {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, displayName: name, returnSecureToken: true }),
  });
  let body = await res.json();
  if (body.error?.message === 'EMAIL_EXISTS') {
    const signIn = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
    });
    body = await signIn.json();
  }
  if (!body.localId) throw new Error(`auth emulator: ${JSON.stringify(body)}`);
  return body.localId;
}

const toValue = (v) => {
  if (v === null) return { nullValue: null };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { integerValue: String(v) };
  if (typeof v === 'string') return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
};

// "Bearer owner" bypasses Security Rules; only the emulator accepts it.
async function set(path, data) {
  const res = await fetch(`${FIRESTORE}/${path}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify(toValue(data).mapValue),
  });
  if (!res.ok) throw new Error(`seed ${path}: ${res.status} ${await res.text()}`);
}

async function seed() {
  const mia = await createUser('Mia', 'mia@example.test');
  const leo = await createUser('Leo', 'leo@example.test');
  const now = new Date();
  await set(`calendars/${CALENDAR_ID}`, {
    ownerUid: mia,
    memberUids: [mia, leo],
    members: {
      [mia]: { role: 'owner', name: 'Mia', joinedAt: now },
      [leo]: { role: 'editor', name: 'Leo', joinedAt: new Date(now.getTime() + 1000) },
    },
  });

  // No meals or trips yet: the calendar starts empty, as it does for a new couple.
}

// Runs last, once the helpers above are defined.
const emulators = spawn(
  'npx',
  ['firebase', 'emulators:start', '--config', 'firebase.dev.json', '--project', projectId, '--only', 'auth,firestore'],
  { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] },
);
emulators.stdout.on('data', (chunk) => process.stdout.write(chunk));
const stop = () => emulators.kill('SIGINT');
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
emulators.on('exit', (code) => process.exit(code ?? 0));

// Every connected Android device or emulator, so a phone and the emulator can both be plugged in.
const adbDevices = spawnSync('adb', ['devices'], { encoding: 'utf8' }).stdout ?? '';
for (const serial of adbDevices.split('\n').slice(1).filter((l) => l.endsWith('\tdevice')).map((l) => l.split('\t')[0])) {
  for (const port of [9099, 8080]) spawnSync('adb', ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], { stdio: 'ignore' });
}

try {
  await waitFor(`${AUTH}/`);
  await waitFor('http://127.0.0.1:8080/');
  await seed();
} catch (error) {
  // Do not leave the emulators running when seeding fails.
  console.error(error);
  stop();
}
console.log(`\nSeeded empty calendar "${CALENDAR_ID}". Sign in as mia@example.test or leo@example.test, password "${PASSWORD}".\n`);
