// S3: account switching and local cache isolation on one phone (docs/roadmap.md Phase 0).
// Chosen sign-out flow (spike report): check for unsynced edits first and warn; only when the
// user confirms, terminate Firestore and clear its cache, then sign out.
import { adminGet, adminSet, user } from '../admin.mjs';
import * as M from '../model.mjs';
import { APP, sleep } from './lib.mjs';

const DAY = '2027-01-12';
const NEW_DAY = '2027-01-15';

export async function runS3(h, { check, note }) {
  const A = await user('s3-a');
  const B = await user('s3-b');
  const cid = 'c3';
  const path = M.paths.meal(cid, DAY, A.uid);
  await adminSet(M.paths.calendar(cid), M.calendar([{ uid: A.uid, role: M.Role.Owner }]));
  await adminSet(path, M.meal(A.uid, { date: DAY, name: "A's private meal" }));

  await h.fresh();
  await h.signIn(A);
  let since = h.seq();
  await h.subscribe('meals', M.paths.meals(cid));
  await h.waitEvent(since, (e) => e.type === 'snapshot' && e.sub === 'meals' && !e.fromCache, 20000);
  await h.unsubscribe('meals');

  // Probe used before sign-out: does waitForPendingWrites settle quickly?
  const idle = await h.pendingProbe('idle');
  h.offline();
  await sleep(500);
  await h.write([
    { kind: 'update', path, data: M.edit(A.uid, { name: 'A offline edit' }), tag: 'a-edit' },
    { kind: 'set', path: M.paths.meal(cid, NEW_DAY, A.uid), data: M.meal(A.uid, { date: NEW_DAY, name: 'A offline create' }), tag: 'a-create' },
  ]);
  await sleep(1000);
  const withPending = await h.pendingProbe('pending');
  check('S3.3', 'Unsynced edits can be detected before sign-out (probe settles when idle, not while edits are queued)',
    idle === 'settled' && withPending === 'pending', { idle, withPending });

  // Without clearing: sign out A, sign in B on the same phone.
  await h.cmd('signOut');
  await h.signIn(B);
  const leaked = await h.read(path);
  note('S3', `Without clearing the cache, B can read A's cached meal: ${leaked?.exists === true ? 'yes' : 'no'} (${leaked?.error?.code ?? 'read ok'})`);
  h.online();
  await h.cmd('disableNetwork');
  await h.cmd('enableNetwork');
  await sleep(5000);
  const whileB = await adminGet(path);
  await h.cmd('signOut');
  await h.signIn(A);
  await h.cmd('disableNetwork');
  await h.cmd('enableNetwork');
  let back;
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    back = await adminGet(path);
    if (back?.name === 'A offline edit') break;
    await sleep(500);
  }
  const created = await adminGet(M.paths.meal(cid, NEW_DAY, A.uid));
  check('S3.2', "A's unsynced edits are not sent while B is signed in, and are sent as A after A signs back in",
    whileB?.name === "A's private meal" && back?.name === 'A offline edit' && back?.updatedBy === A.uid && created?.updatedBy === A.uid,
    { whileB: whileB?.name, afterA: back?.name, updatedByA: back?.updatedBy === A.uid, createdByA: created?.updatedBy === A.uid });

  // Chosen flow: user confirmed sign-out, so clear the cache first.
  since = h.seq();
  await h.subscribe('meals', M.paths.meals(cid));
  await h.waitEvent(since, (e) => e.type === 'snapshot' && e.sub === 'meals' && !e.fromCache, 20000);
  await h.unsubscribe('meals');
  h.offline();
  await sleep(500);
  await h.write([{ kind: 'update', path, data: M.edit(A.uid, { name: 'lost on purpose' }), tag: 'a-lost' }]);
  await sleep(1000);
  await h.cmd('terminate');
  const cleared = await h.cmd('clearPersistence', {}, { soft: true });
  await h.cmd('signOut');
  await h.cmd('init', { app: APP }); // reconnect the new Firestore instance to the emulator
  await h.signIn(B);
  const afterClear = await h.read(path);
  check('S3.1', "After the chosen sign-out flow, B cannot read A's data offline",
    !cleared?.error && afterClear?.exists !== true, { clearPersistence: cleared?.error ?? 'ok', bRead: afterClear?.error?.code ?? { exists: afterClear?.exists } });
  h.online();
  await h.cmd('signOut');
}
