/// <reference types="node" />
// Creating the calendar on first sign-in (ADR-0006): Security Rules, the Firestore data layer and
// the watchMyCalendar flow, against the Firestore emulator. Each authenticatedContext is its own
// Firebase app, so two contexts for one uid act as two phones of the same account.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import {
  collection,
  deleteDoc,
  disableNetwork,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { watchMyCalendar, type CalendarState, type MyCalendarDeps } from '../src/calendar/myCalendar';
import { createMyCalendar, firestoreCalendarDeps } from '../src/data/calendars';

const ME = 'me';
const OTHER = 'other';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-irilia-test',
    firestore: {
      host: '127.0.0.1',
      port: 8380,
      rules: readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8'),
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const phone = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const raw = (db: Firestore) => db as unknown as ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;

const adminRead = async (p: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), p))).data();
  });
  return data;
};

// These phones sign in without an email, so no invite is checked (that flow is in invites.test.ts).
const verifiedEmail = async () => true;

const member = (role = 'owner', name = 'Alex') => ({ role, name, joinedAt: serverTimestamp() });
const ownCalendar = (uid: string, overrides: object = {}) => ({
  ownerUid: uid,
  memberUids: [uid],
  members: { [uid]: member() },
  ...overrides,
});

// Runs watchMyCalendar and resolves with the first state that matches.
function watch(deps: MyCalendarDeps, uid: string, name: string) {
  const states: CalendarState[] = [];
  const waiters: Array<{ match: (s: CalendarState) => boolean; resolve: (s: CalendarState) => void }> = [];
  const stop = watchMyCalendar(deps, { uid, email: null }, () => name, (state) => {
    states.push(state);
    waiters.filter((w) => w.match(state)).forEach((w) => w.resolve(state));
  });
  const until = (match: (s: CalendarState) => boolean) =>
    new Promise<CalendarState>((resolve) => {
      const seen = states.find(match);
      if (seen) resolve(seen);
      else waiters.push({ match, resolve });
    });
  return { states, stop, until, ready: () => until((s) => s.status !== 'loading') };
}

describe('calendar Security Rules', () => {
  test('a user can create their own calendar, as its only owner', async () => {
    await assertSucceeds(createMyCalendar(phone(ME), ME, 'Alex'));
    const stored = await adminRead(`calendars/${ME}`);
    expect(stored).toMatchObject({ ownerUid: ME, memberUids: [ME], members: { [ME]: { role: 'owner', name: 'Alex' } } });
  });

  test('a calendar for someone else, or with an id other than the uid, is rejected', async () => {
    await assertFails(createMyCalendar(phone(ME), OTHER, 'Alex'));
    await assertFails(setDoc(doc(raw(phone(ME)), 'calendars', 'random-id'), ownCalendar(ME)));
  });

  test('extra members, another role, a client joinedAt or a non-string name are rejected', async () => {
    const db = raw(phone(ME));
    const ref = doc(db, 'calendars', ME);
    await assertFails(setDoc(ref, ownCalendar(ME, { memberUids: [ME, OTHER] })));
    await assertFails(setDoc(ref, ownCalendar(ME, { members: { [ME]: member(), [OTHER]: member('editor') } })));
    await assertFails(setDoc(ref, ownCalendar(ME, { members: { [ME]: member('editor') } })));
    await assertFails(setDoc(ref, ownCalendar(ME, { ownerUid: OTHER })));
    await assertFails(setDoc(ref, ownCalendar(ME, { members: { [ME]: { ...member(), joinedAt: new Date() } } })));
    await assertFails(setDoc(ref, ownCalendar(ME, { members: { [ME]: { ...member(), name: 42 } } })));
    // Control: the same helper without the change is accepted, so the rejections above are real.
    await assertSucceeds(setDoc(ref, ownCalendar(ME)));
  });

  test('signed out, nothing can be created', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, 'calendars', ME), ownCalendar(ME)));
  });

  test('once it exists it cannot be created again, changed or deleted', async () => {
    await createMyCalendar(phone(ME), ME, 'Alex');
    const db = raw(phone(ME));
    await assertFails(createMyCalendar(phone(ME), ME, 'Someone else'));
    await assertFails(updateDoc(doc(db, 'calendars', ME), { 'members.me.role': 'editor' }));
    await assertFails(deleteDoc(doc(db, 'calendars', ME)));
    expect((await adminRead(`calendars/${ME}`))?.members).toMatchObject({ [ME]: { name: 'Alex' } });
  });

  test('the "my calendars" query finds only calendars the user belongs to', async () => {
    await createMyCalendar(phone(ME), ME, 'Alex');
    await createMyCalendar(phone(OTHER), OTHER, 'Sam');
    const mine = (uid: string, db: Firestore) =>
      getDocs(query(collection(raw(db), 'calendars'), where('memberUids', 'array-contains', uid)));
    expect((await assertSucceeds(mine(ME, phone(ME)))).docs.map((d) => d.id)).toEqual([ME]);
    // Asking for someone else's calendars is rejected.
    await assertFails(mine(OTHER, phone(ME)));
  });
});

describe('watchMyCalendar with Firestore', () => {
  test('first sign-in creates the calendar and opens it once the server confirms', async () => {
    const w = watch(firestoreCalendarDeps(phone(ME), verifiedEmail), ME, 'Alex');
    expect(await w.ready()).toEqual({ status: 'ready', calendarId: ME });
    w.stop();
    expect((await adminRead(`calendars/${ME}`))?.members).toMatchObject({ [ME]: { role: 'owner', name: 'Alex' } });
  });

  test('an existing calendar opens without being written again', async () => {
    await createMyCalendar(phone(ME), ME, 'Alex');
    const deps = firestoreCalendarDeps(phone(ME), verifiedEmail);
    const create = jest.spyOn(deps, 'create');
    const w = watch(deps, ME, 'Changed');
    expect(await w.ready()).toEqual({ status: 'ready', calendarId: ME });
    w.stop();
    expect(create).not.toHaveBeenCalled();
  });

  test('two phones signing in at once both open the same calendar, and the first one is kept', async () => {
    // Hold both creates until both phones have seen the server's empty answer.
    let release!: () => void;
    const bothWaiting = new Promise<void>((r) => (release = r));
    let waiting = 0;
    const outcomes: Array<{ name: string; ok: boolean }> = [];
    const holdingPhone = (name: string): MyCalendarDeps => {
      const deps = firestoreCalendarDeps(phone(ME), verifiedEmail);
      return {
        ...deps,
        create: async (uid, n) => {
          if (++waiting === 2) release();
          await bothWaiting;
          try {
            await deps.create(uid, n);
            outcomes.push({ name, ok: true });
          } catch (error) {
            outcomes.push({ name, ok: false });
            throw error;
          }
        },
      };
    };

    const a = watch(holdingPhone('Phone A'), ME, 'Phone A');
    const b = watch(holdingPhone('Phone B'), ME, 'Phone B');
    const [stateA, stateB] = await Promise.all([a.ready(), b.ready()]);
    a.stop();
    b.stop();

    expect(stateA).toEqual({ status: 'ready', calendarId: ME });
    expect(stateB).toEqual({ status: 'ready', calendarId: ME });
    expect(outcomes).toHaveLength(2);
    expect(outcomes.filter((o) => o.ok)).toHaveLength(1);
    const winner = outcomes.find((o) => o.ok)!.name;
    expect((await adminRead(`calendars/${ME}`))?.members).toMatchObject({ [ME]: { name: winner } });
  });

  // Reopening from the persisted cache after an app restart is checked on the iOS simulator; here the
  // first listener keeps the calendar in the in-memory cache.
  test('offline with the calendar in the cache, it opens at once', async () => {
    const db = phone(ME);
    const first = watch(firestoreCalendarDeps(db, verifiedEmail), ME, 'Alex');
    await first.ready();
    await disableNetwork(raw(db));
    // A second watch on the same phone, as after reopening; the first keeps the cache warm.
    const reopened = watch(firestoreCalendarDeps(db, verifiedEmail), ME, 'Alex');
    expect(await reopened.ready()).toEqual({ status: 'ready', calendarId: ME });
    first.stop();
    reopened.stop();
  });

  test('offline with an empty cache, it waits and creates nothing', async () => {
    const db = phone(ME);
    await disableNetwork(raw(db));
    const firestoreDeps = firestoreCalendarDeps(db, verifiedEmail);
    const create = jest.spyOn(firestoreDeps, 'create');
    // Count snapshots, so the test cannot pass just because none arrived.
    const seen: boolean[] = [];
    const deps: MyCalendarDeps = {
      ...firestoreDeps,
      listen: (uid, onSnapshot, onError) =>
        firestoreDeps.listen(uid, (s) => { seen.push(s.fromServer); onSnapshot(s); }, onError),
    };
    const w = watch(deps, ME, 'Alex');
    await new Promise((r) => setTimeout(r, 500));
    w.stop();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((fromServer) => !fromServer)).toBe(true);
    expect(w.states).toEqual([{ status: 'loading' }]);
    expect(create).not.toHaveBeenCalled();
    expect(await adminRead(`calendars/${ME}`)).toBeUndefined();
  });
});
