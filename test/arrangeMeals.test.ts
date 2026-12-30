/// <reference types="node" />
// Phase 2 "替其他成員安排餐點" (docs/roadmap.md, ADR-0004): an owner or editor plans,
// changes and deletes another member's meal. Security Rules and the data layer,
// against the Firestore emulator.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { CalendarContext } from '../src/data/context';
import { addItem, removeItem, setItemDone } from '../src/data/items';
import type { Listing } from '../src/data/lists';
import { deleteMeal, editMeal, listenMeals, mealId, planMeal, type MealEdit } from '../src/data/meals';
import { deleteTrip, editTrip, startTrip } from '../src/data/trips';
import { mealsByDay } from '../src/data/mealsByDay';
import { MealType, type Meal } from '../src/model/mealPlan';

const OWNER = 'owner';
const EDITOR = 'editor';
const VIEWER = 'viewer';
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
  calendarId = `arrange${++n}`;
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
const mealRef = (ctx: CalendarContext, id: string) =>
  doc(ctx.db as never, `calendars/${calendarId}/meals/${id}`);
const adminRead = async (id: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), `calendars/${calendarId}/meals/${id}`))).data();
  });
  return data;
};

function serverListing(ctx: CalendarContext, check: (l: Listing<Meal>) => boolean): Promise<Listing<Meal>> {
  return new Promise((resolve, reject) => {
    let done = false;
    const stop = listenMeals(ctx, (l) => {
      if (done || !l.serverConfirmed || !check(l)) return;
      done = true;
      setTimeout(stop);
      resolve(l);
    }, reject);
  });
}

describe('arranging meals for other members', () => {
  test("an editor plans the owner's dinner, and the owner sees it on their own seat", async () => {
    await assertSucceeds(
      planMeal(as(EDITOR), { date: DATE, ownerUid: OWNER, type: MealType.EatOut, name: 'Ramen', items: ['Book a table'] }),
    );

    const listing = await serverListing(as(OWNER), (l) => l.docs.length === 1);
    const seat = mealsByDay(listing.docs, [OWNER, EDITOR, VIEWER])[DATE];
    expect(Object.keys(seat)).toEqual([OWNER]);
    expect(seat[OWNER]).toMatchObject({ ownerUid: OWNER, updatedBy: EDITOR, type: MealType.EatOut, name: 'Ramen' });
    expect(Object.values(seat[OWNER].items).map((i) => i.text)).toEqual(['Book a table']);
  });

  test("an editor can change, check off and delete another member's meal", async () => {
    await planMeal(as(OWNER), { date: DATE, type: MealType.Cook, items: ['Buy tofu'] });
    const editor = as(EDITOR);
    const id = mealId(DATE, OWNER);
    const meal = { kind: 'meals', id } as const;

    await assertSucceeds(editMeal(editor, id, { type: MealType.Leftovers, name: 'Curry' }));
    const added = addItem(editor, meal, 'Heat rice');
    await assertSucceeds(added.saved);
    await assertSucceeds(setItemDone(editor, meal, added.id, true));
    await assertSucceeds(removeItem(editor, meal, added.id));
    await assertSucceeds(deleteMeal(editor, id));
    expect(await adminRead(id)).toMatchObject({
      ownerUid: OWNER,
      type: MealType.Leftovers,
      name: 'Curry',
      deletedBy: EDITOR,
      updatedBy: EDITOR,
    });
  });

  test('the owner can plan a meal for a viewer, who sees it but cannot change it', async () => {
    await assertSucceeds(planMeal(as(OWNER), { date: DATE, ownerUid: VIEWER, type: MealType.Cook }));
    const viewer = as(VIEWER);

    const listing = await serverListing(viewer, (l) => l.docs.length === 1);
    expect(mealsByDay(listing.docs, [OWNER, EDITOR, VIEWER])[DATE][VIEWER]).toMatchObject({ updatedBy: OWNER });
    await assertFails(editMeal(viewer, mealId(DATE, VIEWER), { name: 'Mine' }));
    await assertFails(planMeal(viewer, { date: '2027-01-13', ownerUid: OWNER, type: MealType.Cook }));
  });

  test('a meal cannot be handed to another member; its owner is fixed by its id', async () => {
    const editor = as(EDITOR);
    const id = mealId(DATE, OWNER);
    await planMeal(editor, { date: DATE, ownerUid: OWNER, type: MealType.Cook });

    // The data layer drops ownerUid from an edit, so the meal stays the owner's.
    await assertSucceeds(editMeal(editor, id, { ownerUid: VIEWER, name: 'Soup' } as MealEdit));
    expect(await adminRead(id)).toMatchObject({ ownerUid: OWNER, name: 'Soup' });
    // Written directly, the change is rejected because the id no longer matches.
    await assertFails(
      updateDoc(mealRef(editor, id), { ownerUid: VIEWER, updatedBy: EDITOR, updatedAt: serverTimestamp() }),
    );
  });

  test("planning someone's day again replaces their meal, items included (last write wins, ADR-0003)", async () => {
    await planMeal(as(OWNER), { date: DATE, type: MealType.Cook, name: 'Soup', items: ['Buy tofu'] });
    await assertSucceeds(planMeal(as(EDITOR), { date: DATE, ownerUid: OWNER, type: MealType.EatOut }));

    expect(await adminRead(mealId(DATE, OWNER))).toMatchObject({
      ownerUid: OWNER,
      type: MealType.EatOut,
      name: '',
      items: {},
      updatedBy: EDITOR,
    });
  });

  test('nobody can plan a new meal for a removed member; their live meals stay editable', async () => {
    await planMeal(as(OWNER), { date: DATE, ownerUid: EDITOR, type: MealType.Cook });
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), 'calendars', calendarId), { memberUids: [OWNER, VIEWER] }, { merge: true });
    });
    const owner = as(OWNER);

    await assertFails(planMeal(owner, { date: '2027-01-13', ownerUid: EDITOR, type: MealType.Cook }));
    await assertSucceeds(editMeal(owner, mealId(DATE, EDITOR), { name: 'Soup' }));
    // A deleted meal of theirs cannot be planned again either, which would bring it back.
    await planMeal(owner, { date: '2027-01-14', ownerUid: OWNER, type: MealType.Cook });
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), `calendars/${calendarId}/meals/${mealId('2027-01-14', EDITOR)}`), {
        date: '2027-01-14', ownerUid: EDITOR, type: MealType.Cook, backgroundColor: 'color1', name: '', items: {},
        deletedAt: new Date(), deletedBy: OWNER, updatedBy: OWNER, updatedAt: new Date(),
      });
    });
    await assertFails(planMeal(owner, { date: '2027-01-14', ownerUid: EDITOR, type: MealType.Cook }));
    // Their meal stays in the calendar but has no seat.
    const listing = await serverListing(owner, (l) => l.docs.length === 2);
    expect(Object.keys(mealsByDay(listing.docs, [OWNER, VIEWER]))).toEqual(['2027-01-14']);
  });

  test("a removed member's deleted shopping trip can still be changed and restored, as before", async () => {
    const trip = startTrip(as(EDITOR), { name: 'Market' });
    await trip.saved;
    await deleteTrip(as(EDITOR), trip.id);
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), 'calendars', calendarId), { memberUids: [OWNER, VIEWER] }, { merge: true });
    });
    const owner = as(OWNER);

    await assertSucceeds(editTrip(owner, trip.id, { name: 'Night market' }));
    await assertSucceeds(
      updateDoc(doc(owner.db as never, `calendars/${calendarId}/trips/${trip.id}`), {
        deletedAt: null,
        deletedBy: null,
        updatedBy: OWNER,
        updatedAt: serverTimestamp(),
      }),
    );
  });
});
