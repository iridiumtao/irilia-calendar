/// <reference types="node" />
// Owner, editor and viewer (ADR-0004): what listenCalendar tells each member, and that the app's
// permission table (src/calendar/permissions.ts) agrees with Security Rules, against the emulator.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import type { CalendarListing } from '../src/calendar/calendarInfo';
import { can } from '../src/calendar/permissions';
import { listenCalendar } from '../src/data/calendars';
import type { CalendarContext } from '../src/data/context';
import { planMeal } from '../src/data/meals';
import { MealType, Role } from '../src/model/mealPlan';

const OWNER = 'owner';
const EDITOR = 'editor';
const VIEWER = 'viewer';
const STRANGER = 'stranger';
const DATE = '2027-01-12';

let env: RulesTestEnvironment;
let calendarId = '';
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

beforeEach(async () => {
  await env.clearFirestore();
  calendarId = `cal${++n}`;
  const member = (role: string, joined: number) => ({ role, name: role, joinedAt: new Date(joined) });
  await env.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), 'calendars', calendarId), {
      ownerUid: OWNER,
      memberUids: [OWNER, EDITOR, VIEWER],
      members: {
        [VIEWER]: member('viewer', 3000),
        [OWNER]: member('owner', 1000),
        [EDITOR]: member('editor', 2000),
      },
    });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const as = (uid: string): CalendarContext => ({ db: db(uid), calendarId, uid });

// Resolves with the first listing from the server, or rejects with the listener's error.
function firstListing(uid: string) {
  return new Promise<CalendarListing>((resolve, reject) => {
    const stop = listenCalendar(
      db(uid),
      calendarId,
      uid,
      (listing) => {
        if (!listing.fromServer) return;
        stop();
        resolve(listing);
      },
      (error) => {
        stop();
        reject(error);
      },
    );
  });
}

describe('listenCalendar', () => {
  test.each([
    [OWNER, Role.Owner],
    [EDITOR, Role.Editor],
    [VIEWER, Role.Viewer],
  ])('%s sees every member in joining order, and their own role', async (uid, role) => {
    const listing = await firstListing(uid);
    expect(listing.myRole).toBe(role);
    expect(listing.ownerUid).toBe(OWNER);
    expect(listing.members.map((m) => [m.uid, m.role])).toEqual([
      [OWNER, Role.Owner],
      [EDITOR, Role.Editor],
      [VIEWER, Role.Viewer],
    ]);
  });

  test('hears a role change', async () => {
    const roles: Array<Role | null> = [];
    let onReady = () => {};
    let onViewer = () => {};
    const ready = new Promise<void>((resolve) => (onReady = resolve));
    const changed = new Promise<void>((resolve) => (onViewer = resolve));
    const stop = listenCalendar(
      db(EDITOR),
      calendarId,
      EDITOR,
      (listing) => {
        roles.push(listing.myRole);
        if (listing.fromServer) onReady();
        if (listing.myRole === Role.Viewer) onViewer();
      },
      () => {},
    );
    try {
      await ready; // this listener has the server's view before the role changes
      await env.withSecurityRulesDisabled(async (admin) => {
        await updateDoc(doc(admin.firestore(), 'calendars', calendarId), { [`members.${EDITOR}.role`]: 'viewer' });
      });
      await changed;
      expect(roles[0]).toBe(Role.Editor);
    } finally {
      stop();
    }
  });

  test('someone who is not a member gets an error, not an empty calendar', async () => {
    await expect(firstListing(STRANGER)).rejects.toBeTruthy();
  });
});

describe('the permission table matches Security Rules', () => {
  test.each([OWNER, EDITOR, VIEWER])('planning a meal as %s', async (uid) => {
    const { myRole } = await firstListing(uid);
    const write = planMeal(as(uid), { date: DATE, ownerUid: OWNER, type: MealType.Cook });
    await (can(myRole, 'editPlans') ? assertSucceeds(write) : assertFails(write));
  });
});
