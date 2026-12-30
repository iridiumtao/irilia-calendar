/// <reference types="node" />
// Removed from a calendar (ADR-0004 被移出之後): watchMyCalendar with the Firestore data layer records
// the removal once and stays on that calendar until the user moves on, a leave on this phone is not
// a removal, and what was downloaded stays readable from the cache, read-only. Against the Firestore emulator with the product rules.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { doc, memoryLocalCache, memoryLruGarbageCollector, setDoc, updateDoc } from 'firebase/firestore';
import { watchMyCalendar, type CalendarState, type MyCalendarDeps } from '../src/calendar/myCalendar';
import { unseenRemoval } from '../src/calendar/removedCalendars';
import { firestoreCalendarDeps } from '../src/data/calendars';
import type { Listing } from '../src/data/lists';
import { listenMeals } from '../src/data/meals';
import { leaveCalendar, stopSharing } from '../src/data/memberChanges';
import { readRemovedCalendar, removedCalendarsFor } from '../src/data/removedCalendars';
import { listenTrips } from '../src/data/trips';
import type { Meal, Trip } from '../src/model/mealPlan';

const OWNER = 'owner';
const ANN = 'ann';
const CAL = OWNER;
const DATE = '2027-01-12';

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

const stamp = (uid: string) => ({ updatedBy: uid, updatedAt: new Date() });

// Ann is an editor in the owner's calendar, with one meal of each and a shopping trip.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (admin) => {
    const db = admin.firestore();
    await setDoc(doc(db, 'calendars', CAL), {
      ownerUid: OWNER,
      memberUids: [OWNER, ANN],
      members: {
        [OWNER]: { role: 'owner', name: 'Owner', joinedAt: new Date(1) },
        [ANN]: { role: 'editor', name: 'Ann', joinedAt: new Date(2) },
      },
    });
    const meal = (ownerUid: string, name: string) => ({
      date: DATE,
      ownerUid,
      type: 'self cook',
      backgroundColor: 'color1',
      name,
      // b was removed on one phone and ticked on another, so it has no text (ADR-0003).
      items: { a: { text: 'rice', done: false, addedAt: new Date() }, b: { done: true } },
      deletedAt: null,
      deletedBy: null,
      ...stamp(ownerUid),
    });
    await setDoc(doc(db, 'calendars', CAL, 'meals', `${DATE}_${OWNER}`), meal(OWNER, 'Curry'));
    await setDoc(doc(db, 'calendars', CAL, 'meals', `${DATE}_${ANN}`), meal(ANN, 'Soup'));
    await setDoc(doc(db, 'calendars', CAL, 'meals', `2027-01-11_${ANN}`), {
      ...meal(ANN, 'Deleted'),
      date: '2027-01-11',
      deletedAt: new Date(),
      deletedBy: ANN,
    });
    await setDoc(doc(db, 'calendars', CAL, 'trips', 'market'), {
      ownerUid: OWNER,
      name: 'Market',
      date: null,
      items: {},
      deletedAt: null,
      deletedBy: null,
      ...stamp(OWNER),
    });
  });
});

// A phone that keeps documents no listener needs any more, as the app's persistent cache does
// (the test SDK's default memory cache drops them as soon as a listener ends).
const phone = (uid: string) =>
  env
    .authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true })
    .firestore({ localCache: memoryLocalCache({ garbageCollector: memoryLruGarbageCollector() }) } as never) as unknown as Firestore;
const ownerCtx = () => ({ db: phone(OWNER), calendarId: CAL, uid: OWNER });

const running: Array<() => void> = [];
afterEach(() => running.splice(0).forEach((stop) => stop()));

const until = (check: () => boolean, ms = 10000) =>
  new Promise<void>((resolve, reject) => {
    const started = Date.now();
    const waiting = new Error(`timed out waiting for ${check}`);
    const tick = () => {
      if (check()) resolve();
      else if (Date.now() - started > ms) reject(waiting);
      else setTimeout(tick, 20);
    };
    tick();
  });

// Runs watchMyCalendar on a phone, as the app does.
function watchOn(db: Firestore, deps: MyCalendarDeps = firestoreCalendarDeps(db, async () => true)) {
  const states: CalendarState[] = [];
  const stop = watchMyCalendar(deps, { uid: ANN, email: `${ANN}@example.com` }, () => 'Ann', (state) =>
    states.push(state),
  );
  running.push(stop);
  return { states, stop, last: () => states[states.length - 1] };
}

// Ann's phone with the calendar open and its meals and trips downloaded, as the app runs.
async function annWithCalendarOpen() {
  const db = phone(ANN);
  const { states, stop: stopWatch, last } = watchOn(db);
  const ctx = { db, calendarId: CAL, uid: ANN };
  let meals: Listing<Meal> | null = null;
  let trips: Listing<Trip> | null = null;
  const ignore = () => {}; // a refused listener is the app's concern, not this test's
  const stopMeals = listenMeals(ctx, (l) => (meals = l), ignore);
  const stopTrips = listenTrips(ctx, (l) => (trips = l), ignore);
  running.push(stopMeals, stopTrips);
  await until(() => states.some((s) => s.status === 'ready' && s.calendarId === CAL));
  await until(() => meals?.serverConfirmed === true && trips?.serverConfirmed === true);
  return {
    db,
    states,
    last,
    stopWatch,
    stopLists: () => {
      stopMeals();
      stopTrips();
    },
    removed: removedCalendarsFor(db.app.name, ANN),
  };
}

describe('removed from a calendar', () => {
  test('the removal is recorded once with the members, and the old content reads from the cache', async () => {
    const ann = await annWithCalendarOpen();
    await stopSharing(ownerCtx(), ANN);

    await until(() => ann.removed.list().length > 0);
    const [removal] = ann.removed.list();
    expect(removal).toMatchObject({ calendarId: CAL, seen: false });
    expect(removal.members.map((m) => [m.uid, m.name])).toEqual([
      [OWNER, 'Owner'],
      [ANN, 'Ann'],
    ]);
    expect(unseenRemoval(ann.removed.list())?.calendarId).toBe(CAL);
    // The app stays on the old calendar, read-only, until Ann moves on.
    await until(() => ann.last().status === 'removed');
    expect(ann.last()).toMatchObject({ status: 'removed', calendarId: CAL });
    ann.stopLists(); // the app stops listening to the old calendar; its documents stay in the cache

    const view = await readRemovedCalendar(ann.db, removal);
    expect(view.readOnly).toBe(true);
    expect(view.downloaded).toBe(true);
    expect(view.meals.map((m) => m.name).sort()).toEqual(['Curry', 'Soup']); // the deleted one left out
    expect(Object.values(view.meals[0].items).map((i) => i.text)).toEqual(['rice']); // the item without text left out
    expect(view.trips.map((t) => t.name)).toEqual(['Market']);

    ann.removed.markSeen(CAL);
    expect(unseenRemoval(ann.removed.list())).toBeNull();
    expect(ann.removed.list()).toHaveLength(1);

    // Moving on: as on a first sign-in, Ann gets her own calendar; the old one stays readable.
    const removed = ann.last();
    if (removed.status !== 'removed') throw new Error('not removed');
    removed.moveOn();
    await until(() => ann.states.some((s) => s.status === 'ready' && s.calendarId === ANN));
    expect((await readRemovedCalendar(ann.db, ann.removed.list()[0])).meals).toHaveLength(2);
  });

  test('after a restart with the calendar no longer in the cache but its meals still there, the removal is found', async () => {
    const ann = await annWithCalendarOpen();
    ann.stopWatch(); // the app is closed
    ann.stopLists();
    await stopSharing(ownerCtx(), ANN);

    // Reopened: the cache no longer lists the calendar (as when its document was dropped from the
    // cache), so only the calendar remembered on the phone tells this phone it was open.
    const deps = firestoreCalendarDeps(ann.db, async () => true);
    const evicted: MyCalendarDeps = {
      ...deps,
      listen: (uid, onChange, onError) =>
        deps.listen(uid, (snap) => onChange(snap.fromServer ? snap : { ...snap, calendars: [] }), onError),
    };
    const reopened = watchOn(ann.db, evicted);
    await until(() => reopened.last().status === 'removed');
    expect(reopened.last()).toMatchObject({ status: 'removed', calendarId: CAL });
    expect(unseenRemoval(ann.removed.list())?.calendarId).toBe(CAL);
    const view = await readRemovedCalendar(ann.db, ann.removed.list()[0]);
    expect(view.meals.map((m) => m.name).sort()).toEqual(['Curry', 'Soup']);
    expect(view.members.map((m) => m.name)).toEqual(['Owner', 'Ann']);
  });

  test('leaving on this phone is not a removal', async () => {
    const ann = await annWithCalendarOpen();
    await leaveCalendar({ db: ann.db, calendarId: CAL, uid: ANN });
    await until(() => ann.states.some((s) => s.status === 'ready' && s.calendarId === ANN));
    expect(ann.removed.list()).toEqual([]);
  });

  test('joining again forgets the removal, so a later removal is told again', async () => {
    const ann = await annWithCalendarOpen();
    await stopSharing(ownerCtx(), ANN);
    await until(() => ann.removed.list().length > 0);
    ann.removed.markSeen(CAL);

    await env.withSecurityRulesDisabled(async (admin) => {
      await updateDoc(doc(admin.firestore(), 'calendars', CAL), {
        memberUids: [OWNER, ANN],
        [`members.${ANN}`]: { role: 'editor', name: 'Ann', joinedAt: new Date() },
      });
    });
    await until(() => ann.removed.list().length === 0);
    await until(() => ann.last().status === 'ready');
    expect(ann.last()).toEqual({ status: 'ready', calendarId: CAL });
  });

  test('with nothing left in the cache it reads as not downloaded, without an error', async () => {
    const elsewhere = phone(ANN);
    const view = await readRemovedCalendar(elsewhere, { calendarId: CAL, removedAt: 1, seen: false, movedOn: false, members: [] });
    expect(view).toMatchObject({ readOnly: true, downloaded: false, meals: [], trips: [], members: [] });
  });
});
