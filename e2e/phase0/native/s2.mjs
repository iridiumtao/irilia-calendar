// S2: rejected writes and the pending state, on a real Firestore SDK (docs/roadmap.md Phase 0).
import { adminGet, adminSet, user } from '../admin.mjs';
import * as M from '../model.mjs';
import { sleep } from './lib.mjs';

const DAY = '2027-01-12';
const OTHER_DAY = '2027-01-13';
const NEW_DAY = '2027-01-14';
const DENIED = 'firestore/permission-denied';

export async function runS2(h, { check, note }) {
  const A = await user('s2-member');
  const O = await user('s2-owner');
  const seed = async (cid, role = M.Role.Editor) => {
    await adminSet(M.paths.calendar(cid), M.calendar([{ uid: O.uid, role: M.Role.Owner }, { uid: A.uid, role }]));
    await adminSet(M.paths.meal(cid, DAY, A.uid), M.meal(A.uid, { date: DAY, name: 'original' }));
    await adminSet(M.paths.meal(cid, OTHER_DAY, A.uid), M.meal(A.uid, { date: OTHER_DAY, name: 'other original' }));
  };
  const meal = (cid, day = DAY) => M.paths.meal(cid, day, A.uid);
  const bad = (cid, tag) => ({ kind: 'update', path: meal(cid), data: M.edit(A.uid, { type: 'not-a-type' }), tag });
  // Waits until a subscription delivers a snapshot confirmed by the server.
  const serverSnapshot = (since, sub, pred = () => true, timeout = 20000) =>
    h.waitEvent(since, (e) => e.type === 'snapshot' && e.sub === sub && !e.fromCache && pred(e), timeout);

  await h.fresh();
  await h.signIn(A);

  // S2.1 -----------------------------------------------------------------
  {
    const cid = 'c21';
    await seed(cid);
    const since = h.seq();
    await h.write([bad(cid, 's21')]);
    const e = await h.waitEvent(since, (x) => x.type === 'writeSettled' && x.tag === 's21', 15000);
    check('S2.1', 'App open: a rejected write reports an error', e && !e.ok && e.code === DENIED, e ?? 'no settle event in 15 s');
  }

  // S2.2 -----------------------------------------------------------------
  {
    const cid = 'c22';
    await seed(cid);
    h.offline();
    await sleep(500);
    const since = h.seq();
    await h.write([
      { kind: 'set', path: meal(cid, NEW_DAY), data: M.meal(A.uid, { date: NEW_DAY, name: 'created offline' }), tag: 'good1' },
      bad(cid, 'bad'),
      { kind: 'update', path: meal(cid, OTHER_DAY), data: M.edit(A.uid, { name: 'edited offline' }), tag: 'good2' },
    ]);
    await sleep(1000);
    h.online();
    const all = await h.waitEvent(since, () => ['good1', 'bad', 'good2'].every((t) => h.settled(since, t)), 20000);
    const [g1, b, g2] = ['good1', 'bad', 'good2'].map((t) => h.settled(since, t));
    const created = await adminGet(meal(cid, NEW_DAY));
    const edited = await adminGet(meal(cid, OTHER_DAY));
    check('S2.2', 'One rejected write does not affect writes to other documents',
      all && g1?.ok && g2?.ok && b && !b.ok && created?.name === 'created offline' && edited?.name === 'edited offline',
      { good1: g1?.ok, bad: b?.code ?? b?.ok, good2: g2?.ok, server: [created?.name, edited?.name] });
  }

  // S2.3 -----------------------------------------------------------------
  {
    const cid = 'c23';
    await seed(cid);
    h.offline();
    await sleep(500);
    await h.write([
      { kind: 'set', path: meal(cid, NEW_DAY), data: M.meal(A.uid, { date: NEW_DAY, name: 'queued before restart' }), tag: 'r1' },
      bad(cid, 'r-bad'),
      { kind: 'update', path: meal(cid, OTHER_DAY), data: M.edit(A.uid, { name: 'queued edit' }), tag: 'r2' },
    ]);
    await sleep(1500);
    await h.kill();
    h.online();
    await h.launch();
    const since = h.seq();
    // Using Firestore right after launch sends the restored queue (see spike report).
    await h.subscribe('meals', M.paths.meals(cid));
    let created;
    let edited;
    const end = Date.now() + 20000;
    while (Date.now() < end) {
      created = await adminGet(meal(cid, NEW_DAY));
      edited = await adminGet(meal(cid, OTHER_DAY));
      if (created && edited?.name === 'queued edit') break;
      await sleep(500);
    }
    const original = await adminGet(meal(cid));
    const callbacks = h.events(since).filter((e) => e.type === 'writeSettled').length;
    check('S2.3', 'After a restart, queued valid writes are sent and the invalid one is dropped',
      created?.name === 'queued before restart' && edited?.name === 'queued edit' && original?.type === M.MealType.Cook,
      { created: created?.name ?? null, edited: edited?.name ?? null, rejectedStillCook: original?.type });
    note('S2.3', `Known gap: after the restart the app received ${callbacks} write callbacks, so the dropped write is silent.`);
    await h.unsubscribe('meals');
  }

  // S2.4 -----------------------------------------------------------------
  {
    const cid = 'c24';
    await seed(cid);
    let since = h.seq();
    await h.subscribe('mine', 'calendars', [['memberUids', 'array-contains', A.uid]]);
    await h.subscribe('meal', meal(cid));
    await serverSnapshot(since, 'mine', (e) => e.docs.some((d) => d.id === cid));
    await serverSnapshot(since, 'meal');
    h.offline();
    await sleep(500);
    await h.write([{ kind: 'update', path: meal(cid), data: M.edit(A.uid, { name: 'edited while removed' }), tag: 'rm' }]);
    await sleep(1500);
    await h.kill();
    await adminSet(M.paths.calendar(cid), M.calendar([{ uid: O.uid, role: M.Role.Owner }]));
    h.online();

    let notices = 0;
    const shownBefore = new Set(); // stands in for the app's own "already told" flag
    const detections = [];
    let cached;
    for (const round of [1, 2]) {
      await h.launch();
      since = h.seq();
      await h.subscribe('mine', 'calendars', [['memberUids', 'array-contains', A.uid]]);
      const snap = await serverSnapshot(since, 'mine');
      const removed = !!snap && !snap.docs.some((d) => d.id === cid);
      detections.push(removed);
      if (removed && !shownBefore.has(cid)) { notices++; shownBefore.add(cid); }
      cached = await h.read(meal(cid));
      await h.kill();
    }
    const server = await adminGet(meal(cid));
    check('S2.4', 'Removed while offline: detected on every launch from the server-confirmed calendar list, notice shown once',
      detections.every(Boolean) && notices === 1 && server?.name === 'original',
      { detections, notices, serverName: server?.name });
    check('P2.removed-cache', 'Removed member can still read what was already on the phone',
      cached?.exists === true, { cached: cached?.error ?? { exists: cached?.exists, name: cached?.data?.name } });
    await h.launch();
  }

  // S2.5 -----------------------------------------------------------------
  {
    const cid = 'c25';
    await seed(cid);
    let since = h.seq();
    await h.subscribe('cal', M.paths.calendar(cid));
    await h.subscribe('meal', meal(cid));
    await serverSnapshot(since, 'cal');
    await serverSnapshot(since, 'meal');
    h.offline();
    await sleep(500);
    await h.write([{ kind: 'update', path: meal(cid), data: M.edit(A.uid, { name: 'edited as viewer' }), tag: 'vw' }]);
    await sleep(1500);
    await h.kill();
    await adminSet(M.paths.calendar(cid), M.calendar([{ uid: O.uid, role: M.Role.Owner }, { uid: A.uid, role: M.Role.Viewer }]));
    h.online();
    await h.launch();
    since = h.seq();
    await h.subscribe('cal', M.paths.calendar(cid));
    await h.subscribe('meal', meal(cid));
    const snap = await serverSnapshot(since, 'cal');
    await sleep(3000);
    const role = snap?.data?.members?.[A.uid]?.role ?? null;
    const server = await adminGet(meal(cid));
    check('S2.5', 'Changed to view-only while offline: detected from the server-confirmed role, edit not saved',
      role === M.Role.Viewer && server?.name === 'original', { role, serverName: server?.name });
    await h.unsubscribe('cal');
    await h.unsubscribe('meal');
  }

  // S2.6 -----------------------------------------------------------------
  {
    const cid = 'c26';
    await seed(cid);
    let since = h.seq();
    await h.subscribe('meal', meal(cid));
    await serverSnapshot(since, 'meal');
    h.offline();
    await sleep(500);
    since = h.seq();
    await h.write([{ kind: 'update', path: meal(cid), data: M.edit(A.uid, { name: 'pending edit' }), tag: 'pd' }]);
    const shown = await h.waitEvent(since, (e) => e.type === 'snapshot' && e.sub === 'meal' && e.pending && e.data?.name === 'pending edit', 5000);
    await h.kill();
    await h.launch(); // still offline
    const afterRestart = await h.read(meal(cid));
    h.online();
    since = h.seq();
    await h.subscribe('meal', meal(cid));
    const cleared = await serverSnapshot(since, 'meal', (e) => !e.pending && e.data?.name === 'pending edit');
    check('S2.6', 'Pending mark: shown after an offline edit, kept across a restart, cleared after sync',
      !!shown && afterRestart?.pending === true && !!cleared,
      { shown: !!shown, pendingAfterRestart: afterRestart?.pending ?? afterRestart?.error, cleared: !!cleared });
    await h.unsubscribe('meal');
  }
}
