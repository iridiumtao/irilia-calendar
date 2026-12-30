// Adds two test accounts sharing one empty calendar to the local emulators, for working on the
// two-person UI, and lets connected Android devices reach the emulators and Metro.
//
//   npm run emulators          (in one terminal)
//   npm run seed:emulators     (once the emulators are up; again after each restart)
//   npm run start:emulator
//
// Sign in as mia@example.test or leo@example.test, password "password"; sam@example.test has no
// calendar yet, for trying invites. All three emails count as verified. The calendar is Mia's own
// (its id is her uid, as useMyCalendar creates it), with Leo as an editor. Emulator data is lost
// when the emulators stop. Ports and project match firebase.json and `npm run emulators`.
import { spawnSync } from 'node:child_process';

const PROJECT = 'demo-irilia-dev';
const AUTH = 'http://127.0.0.1:9499';
const FIRESTORE = `http://127.0.0.1:8480/v1/projects/${PROJECT}/databases/(default)/documents`;
const PASSWORD = 'password';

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
  // Verified, as if the verification email was opened: inviting and accepting need it.
  const verify = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId: body.localId, emailVerified: true }),
  });
  if (!verify.ok) throw new Error(`verify ${email}: ${verify.status} ${await verify.text()}`);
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
  await set(`calendars/${mia}`, {
    ownerUid: mia,
    memberUids: [mia, leo],
    members: {
      [mia]: { role: 'owner', name: 'Mia', joinedAt: now },
      [leo]: { role: 'editor', name: 'Leo', joinedAt: new Date(now.getTime() + 1000) },
    },
  });
  // No meals or trips yet: the calendar starts empty, as it does for a new couple.

  // Someone with no calendar yet, to invite: they get their own calendar on first sign-in.
  await createUser('Sam', 'sam@example.test');
}

// Every connected Android phone or emulator: the emulators (9499, 8480) and Metro (8081).
const adbDevices = spawnSync('adb', ['devices'], { encoding: 'utf8' }).stdout ?? '';
const serials = adbDevices
  .split('\n')
  .slice(1)
  .filter((l) => l.endsWith('\tdevice'))
  .map((l) => l.split('\t')[0]);
for (const serial of serials) {
  for (const port of [9499, 8480, 8081]) {
    spawnSync('adb', ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], { stdio: 'ignore' });
  }
}

try {
  await seed();
} catch (error) {
  console.error('Seeding failed. Are the emulators running (npm run emulators)?\n', error.message);
  process.exit(1);
}
console.log(
  `Seeded an empty calendar for Mia and Leo, and Sam with none. Sign in as mia@, leo@ or sam@example.test, password "${PASSWORD}".`,
);
if (serials.length) console.log(`Android devices connected: ${serials.join(', ')}`);
