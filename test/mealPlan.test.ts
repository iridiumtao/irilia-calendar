/// <reference types="node" />
// Security Rules and data layer for meals and shopping trips, against the Firestore emulator.
// Covers the Phase 1 rules checks in docs/roadmap.md; the rest waits for Phase 4 hardening.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { collection, deleteDoc, disableNetwork, doc, enableNetwork, getDoc, getDocs, setDoc } from 'firebase/firestore';
import type { CalendarContext } from '../src/data/context';
import { clearSyncTimes } from '../src/data/syncTime';
import { addItem, removeItem, setItemDone } from '../src/data/items';
import { deleteMeal, editMeal, listenMeals, mealId, planMeal } from '../src/data/meals';
import type { Listing } from '../src/data/lists';
import { deleteTrip, editTrip, listenTrips, startTrip } from '../src/data/trips';
import { MealColor, MealType } from '../src/model/mealPlan';

const OWNER = 'owner';
const EDITOR = 'editor';
const VIEWER = 'viewer';
const STRANGER = 'stranger';
const DATE = '2027-01-12';

let env: RulesTestEnvironment;
let calendarId: string;
let n = 0;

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

// A fresh calendar per test, seeded without rules: an owner, an editor and a viewer.
beforeEach(async () => {
  await env.clearFirestore();
  calendarId = `cal${++n}`;
  const member = (role: string) => ({ role, name: role, joinedAt: new Date() });
  await env.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), 'calendars', calendarId), {
      ownerUid: OWNER,
      memberUids: [OWNER, EDITOR, VIEWER],
      members: { [OWNER]: member('owner'), [EDITOR]: member('editor'), [VIEWER]: member('viewer') },
    });
  });
});

const as = (uid: string): CalendarContext => ({
  db: env.authenticatedContext(uid).firestore() as unknown as Firestore,
  calendarId,
  uid,
});
const adminRead = async (p: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), p))).data();
  });
  return data;
};
const mealPath = (id: string) => `calendars/${calendarId}/meals/${id}`;
const tripPath = (id: string) => `calendars/${calendarId}/trips/${id}`;

describe('meals', () => {
  test('every normal operation is accepted, for every meal type', async () => {
    const me = as(EDITOR);
    const id = mealId(DATE, EDITOR);
    const meal = { kind: 'meals', id } as const;

    for (const type of Object.values(MealType)) {
      await assertSucceeds(planMeal(me, { date: DATE, type, name: 'Soup', items: ['Buy tofu'] }));
    }
    await assertSucceeds(editMeal(me, id, { name: 'Miso soup', backgroundColor: MealColor.Color3 }));
    const added = addItem(me, meal, 'Slice scallions');
    await assertSucceeds(added.saved);
    await assertSucceeds(setItemDone(me, meal, added.id, true));
    await assertSucceeds(removeItem(me, meal, added.id));
    await assertSucceeds(deleteMeal(me, id));
    expect((await adminRead(mealPath(id)))?.deletedBy).toBe(EDITOR);

    // Planning again on a deleted day starts over: old items do not come back.
    await assertSucceeds(planMeal(me, { date: DATE, type: MealType.Cook }));
    const stored = await adminRead(mealPath(id));
    expect(stored).toMatchObject({ deletedAt: null, deletedBy: null, updatedBy: EDITOR });
    expect(stored?.items).toEqual({});
  });

  test('a meal can be planned for another member', async () => {
    await assertSucceeds(planMeal(as(EDITOR), { date: DATE, ownerUid: OWNER, type: MealType.EatOut }));
  });

  test('cut emoji halves are removed before saving', async () => {
    const me = as(OWNER);
    await planMeal(me, { date: DATE, type: MealType.Cook, name: 'Soup \uD83C', items: ['\uDF5C noodles'] });
    const stored = await adminRead(mealPath(mealId(DATE, OWNER)));
    expect(stored?.name).toBe('Soup ');
    expect(Object.values(stored?.items as Record<string, { text: string }>)[0].text).toBe(' noodles');
  });

  test('the listener shows live meals and visible items, and says when the server has confirmed', async () => {
    const me = as(OWNER);
    await planMeal(me, { date: DATE, type: MealType.Cook, items: ['Buy tofu'] });
    await planMeal(me, { date: '2027-01-13', type: MealType.Leftovers });
    await deleteMeal(me, mealId('2027-01-13', OWNER));
    // A checked item whose text was removed by someone else (ADR-0003) stays hidden.
    await env.withSecurityRulesDisabled(async (admin) => {
      const ref = doc(admin.firestore(), mealPath(mealId(DATE, OWNER)));
      const { items } = (await getDoc(ref)).data() as { items: Record<string, unknown> };
      await setDoc(ref, { items: { ...items, leftover: { done: true } } }, { merge: true });
    });

    const listing = await new Promise<Parameters<Parameters<typeof listenMeals>[1]>[0]>((resolve, reject) => {
      const stop = listenMeals(as(VIEWER), (l) => {
        if (!l.serverConfirmed) return;
        stop();
        resolve(l);
      }, reject);
    });
    expect(listing.docs.map((m) => m.id)).toEqual([mealId(DATE, OWNER)]);
    expect(Object.values(listing.docs[0].items).map((i) => i.text)).toEqual(['Buy tofu']);
    expect(listing.unsyncedIds).toEqual([]);
  });
});

describe('trips', () => {
  test('every normal operation is accepted', async () => {
    const me = as(OWNER);
    const started = startTrip(me, { name: 'Weekly shop', items: ['Eggs'] });
    await assertSucceeds(started.saved);
    const trip = { kind: 'trips', id: started.id } as const;
    expect(await adminRead(tripPath(started.id))).toMatchObject({ date: null, ownerUid: OWNER });

    await assertSucceeds(editTrip(me, started.id, { date: DATE, name: 'Big shop' }));
    await assertSucceeds(editTrip(me, started.id, { date: null }));
    const added = addItem(me, trip, 'Rice');
    await assertSucceeds(added.saved);
    await assertSucceeds(setItemDone(me, trip, added.id, true));
    await assertSucceeds(removeItem(me, trip, added.id));
    await assertSucceeds(deleteTrip(me, started.id));
  });

  test('the listener leaves out deleted trips', async () => {
    const me = as(EDITOR);
    const kept = startTrip(me, { name: 'Bakery' });
    const gone = startTrip(me, { name: 'Market' });
    await Promise.all([kept.saved, gone.saved]);
    await deleteTrip(me, gone.id);
    const ids = await new Promise<string[]>((resolve, reject) => {
      const stop = listenTrips(me, (l) => {
        if (!l.serverConfirmed) return;
        stop();
        resolve(l.docs.map((t) => t.id));
      }, reject);
    });
    expect(ids).toEqual([kept.id]);
  });
});

// Resolves with the first listing that passes the check.
function nextListing<T>(
  listen: (ctx: CalendarContext, on: (l: Listing<T>) => void, onError: (e: Error) => void) => () => void,
  ctx: CalendarContext,
  check: (l: Listing<T>) => boolean,
): Promise<Listing<T>> {
  return new Promise((resolve, reject) => {
    let stop: (() => void) | undefined;
    let done = false;
    stop = listen(ctx, (l) => {
      if (done || !check(l)) return;
      done = true;
      stop?.();
      resolve(l);
    }, reject);
    if (done) stop();
  });
}

describe('review fixes', () => {
  test('saving a stale full draft does not bring back a deleted meal or drop new items', async () => {
    const mine = as(OWNER);
    const theirs = as(EDITOR);
    const id = mealId(DATE, OWNER);
    await planMeal(mine, { date: DATE, type: MealType.Cook, name: 'Soup' });
    const draft = { ...(await adminRead(mealPath(id))), name: 'Miso soup' };
    const added = addItem(theirs, { kind: 'meals', id }, 'Tofu');
    await added.saved;
    await deleteMeal(theirs, id);

    await editMeal(mine, id, draft as never);
    const stored = await adminRead(mealPath(id));
    expect(stored?.name).toBe('Miso soup');
    expect(stored?.deletedBy).toBe(EDITOR);
    expect(stored?.deletedAt).not.toBeNull();
    expect(Object.keys(stored?.items as object)).toContain(added.id);
  });

  test('a stale trip draft keeps the delete, and date null still clears the date', async () => {
    const me = as(OWNER);
    const trip = startTrip(me, { name: 'Market', date: DATE });
    await trip.saved;
    const draft = { ...(await adminRead(tripPath(trip.id))), date: null };
    await deleteTrip(as(EDITOR), trip.id);
    await editTrip(me, trip.id, { ...draft, name: undefined } as never);
    const stored = await adminRead(tripPath(trip.id));
    expect(stored).toMatchObject({ date: null, name: 'Market', deletedBy: EDITOR });
  });

  // Accepted gap (ADR-0003): an item added offline to a meal that someone else deletes and plans
  // again lands in the new meal, because both plans share one document id.
  test('an offline item on a deleted meal lands in the re-planned meal', async () => {
    const mine = as(OWNER);
    const theirs = as(EDITOR);
    const id = mealId(DATE, OWNER);
    await planMeal(mine, { date: DATE, type: MealType.Cook });
    await getDoc(doc(mine.db as never, mealPath(id)));
    await disableNetwork(mine.db as never);
    const added = addItem(mine, { kind: 'meals', id }, 'Tofu');
    await deleteMeal(theirs, id);
    await planMeal(theirs, { date: DATE, ownerUid: OWNER, type: MealType.EatOut });
    await enableNetwork(mine.db as never);
    await added.saved;
    const stored = await adminRead(mealPath(id));
    expect(stored?.type).toBe(MealType.EatOut);
    expect((stored?.items as Record<string, { text: string }>)[added.id].text).toBe('Tofu');
  });

  test('a delete made offline counts as unsynced until the server has it', async () => {
    const me = as(OWNER);
    const id = mealId(DATE, OWNER);
    await planMeal(me, { date: DATE, type: MealType.Cook });
    await nextListing(listenMeals, me, (l) => l.serverConfirmed && l.docs.length === 1);
    await disableNetwork(me.db as never);
    const deleted = deleteMeal(me, id);
    const offline = await nextListing(listenMeals, me, (l) => l.docs.length === 0);
    expect(offline.unsyncedIds).toEqual([id]);
    await enableNetwork(me.db as never);
    await deleted;
    const synced = await nextListing(listenMeals, me, (l) => l.serverConfirmed && l.unsyncedIds.length === 0);
    expect(synced.docs).toEqual([]);
  });
});

// What the empty state and the sync-status bar read (ADR-0009). A new listener on a phone
// whose network is off stands in for an app restart while offline.
describe('sync state', () => {
  const appName = (ctx: CalendarContext) => ctx.db.app.name;

  test('an empty calendar reads as downloaded after one server snapshot, even offline later', async () => {
    const me = as(OWNER);
    await disableNetwork(me.db as never);
    const never = await nextListing(listenMeals, me, () => true);
    expect(never).toMatchObject({ docs: [], serverConfirmed: false, upToDate: false, lastSyncedAt: null, downloaded: false });

    await enableNetwork(me.db as never);
    const before = Date.now();
    const online = await nextListing(listenMeals, me, (l) => l.serverConfirmed);
    expect(online).toMatchObject({ docs: [], upToDate: true, downloaded: true });
    expect(online.lastSyncedAt!.getTime()).toBeGreaterThanOrEqual(before);

    await disableNetwork(me.db as never);
    const restarted = await nextListing(listenMeals, me, () => true);
    expect(restarted).toMatchObject({ docs: [], serverConfirmed: false, upToDate: false, downloaded: true });
    expect(restarted.lastSyncedAt!.getTime()).toBeGreaterThanOrEqual(online.lastSyncedAt!.getTime());
    // Trips are downloaded by their own listener.
    expect(await nextListing(listenTrips, me, () => true)).toMatchObject({ lastSyncedAt: null, downloaded: false });
  });

  test('a change not yet confirmed by the server is not up to date', async () => {
    const me = as(OWNER);
    await nextListing(listenMeals, me, (l) => l.upToDate);
    await disableNetwork(me.db as never);
    const saved = planMeal(me, { date: DATE, type: MealType.Cook });
    const offline = await nextListing(listenMeals, me, (l) => l.docs.length === 1);
    expect(offline).toMatchObject({ upToDate: false, downloaded: true });
    await enableNetwork(me.db as never);
    await saved;
    expect(await nextListing(listenMeals, me, (l) => l.upToDate)).toMatchObject({ unsyncedIds: [] });
  });

  test('sync times belong to one user and one Firebase app, and sign-out forgets them', async () => {
    const me = as(OWNER);
    await nextListing(listenMeals, me, (l) => l.serverConfirmed);
    const other = as(EDITOR);
    await disableNetwork(other.db as never);
    expect(await nextListing(listenMeals, other, () => true)).toMatchObject({ downloaded: false });

    await disableNetwork(me.db as never);
    clearSyncTimes(appName(other));
    expect(await nextListing(listenMeals, me, () => true)).toMatchObject({ downloaded: true });
    clearSyncTimes(appName(me));
    expect(await nextListing(listenMeals, me, () => true)).toMatchObject({ lastSyncedAt: null, downloaded: false });
  });
});

describe('access', () => {
  test('nobody can truly delete a meal or a trip', async () => {
    const me = as(OWNER);
    await planMeal(me, { date: DATE, type: MealType.Cook });
    const trip = startTrip(me, { name: 'Market' });
    await trip.saved;
    await assertFails(deleteDoc(doc(me.db as never, mealPath(mealId(DATE, OWNER)))));
    await assertFails(deleteDoc(doc(me.db as never, tripPath(trip.id))));
  });

  test('a viewer can read but not write', async () => {
    await planMeal(as(OWNER), { date: DATE, type: MealType.Cook });
    const viewer = as(VIEWER);
    await assertSucceeds(getDocs(collection(viewer.db as never, `calendars/${calendarId}/meals`)));
    await assertFails(planMeal(viewer, { date: '2027-01-14', type: MealType.Cook }));
    await assertFails(editMeal(viewer, mealId(DATE, OWNER), { name: 'Changed' }));
    await assertFails(startTrip(viewer, { name: 'Market' }).saved);
  });

  test('someone outside the calendar cannot read or write', async () => {
    const stranger = as(STRANGER);
    await assertFails(getDocs(collection(stranger.db as never, `calendars/${calendarId}/meals`)));
    await assertFails(getDocs(collection(stranger.db as never, `calendars/${calendarId}/trips`)));
    await assertFails(planMeal(stranger, { date: DATE, type: MealType.Cook }));
  });

  test('meals of a removed member can still be edited and deleted', async () => {
    const me = as(OWNER);
    await planMeal(as(EDITOR), { date: DATE, type: MealType.Cook });
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), 'calendars', calendarId), { memberUids: [OWNER, VIEWER] }, { merge: true });
    });
    await assertSucceeds(editMeal(me, mealId(DATE, EDITOR), { name: 'Soup' }));
    await assertSucceeds(deleteMeal(me, mealId(DATE, EDITOR)));
  });

  test('a meal cannot be planned for someone outside the calendar', async () => {
    await assertFails(planMeal(as(OWNER), { date: DATE, ownerUid: STRANGER, type: MealType.Cook }));
  });
});
