// S4: listening to the whole calendar keeps every month available offline, and
// "not downloaded yet" can be told apart from "nothing planned" (docs/roadmap.md Phase 0).
import { adminSet, user } from '../admin.mjs';
import * as M from '../model.mjs';
import { sleep } from './lib.mjs';

const MONTHS = ['2027-01', '2027-03', '2027-06'];
const nextMonth = (m) => { const [y, mm] = m.split('-').map(Number); return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; };
const inMonth = (m) => [['date', '>=', `${m}-01`], ['date', '<', `${nextMonth(m)}-01`]];

export async function runS4(h, { check }) {
  const A = await user('s4-a');
  const cid = 'c4';
  await adminSet(M.paths.calendar(cid), M.calendar([{ uid: A.uid, role: M.Role.Owner }]));
  for (const m of MONTHS) {
    await adminSet(M.paths.meal(cid, `${m}-10`, A.uid), M.meal(A.uid, { date: `${m}-10`, name: `meal ${m}` }));
  }
  const whole = [['deletedAt', '==', null]];

  // S4.2: first download has not happened yet (fresh install, offline).
  await h.fresh();
  await h.signIn(A);
  h.offline();
  await sleep(500);
  let since = h.seq();
  await h.subscribe('all', M.paths.meals(cid), whole);
  await sleep(5000);
  const offlineSnaps = h.snapshots(since, 'all');
  const notDownloaded = offlineSnaps.length > 0 && offlineSnaps.every((s) => s.fromCache && s.docs.length === 0);
  h.online();
  const confirmed = await h.waitEvent(since, (e) => e.type === 'snapshot' && e.sub === 'all' && !e.fromCache, 20000);
  check('S4.2', 'Before the first download, snapshots are only fromCache; the first server-confirmed snapshot marks it complete',
    notDownloaded && confirmed?.docs.length === MONTHS.length,
    { offlineSnapshots: offlineSnaps.map((s) => ({ fromCache: s.fromCache, docs: s.docs.length })), confirmedDocs: confirmed?.docs.length ?? null });

  // S4.1: after that one listener, every month is readable offline after a restart.
  await h.unsubscribe('all');
  h.offline();
  await h.kill();
  await h.launch();
  const perMonth = {};
  for (const m of MONTHS) {
    const r = await h.read(M.paths.meals(cid), { where: [...whole, ...inMonth(m)] });
    perMonth[m] = r.error ? r.error.code : r.docs.map((d) => d.data.name);
  }
  check('S4.1', 'After listening to the whole calendar once, any month is available offline after a restart',
    MONTHS.every((m) => Array.isArray(perMonth[m]) && perMonth[m].length === 1 && perMonth[m][0] === `meal ${m}`), perMonth);
  h.online();
}
