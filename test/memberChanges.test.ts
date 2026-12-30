/// <reference types="node" />
// Phase 2 changing a member's role, stopping sharing and leaving (src/data/memberChanges.ts),
// against the Firestore emulator with the product rules (ADR-0004). The rules themselves are tested
// in sharing.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { watchMyCalendar, type CalendarState } from '../src/calendar/myCalendar';
import { firestoreCalendarDeps } from '../src/data/calendars';
import { acceptInvite, findMyInvitesOnServer, inviteByEmail } from '../src/data/invites';
import { planMeal } from '../src/data/meals';
import { changeMemberRole, leaveCalendar, stopSharing } from '../src/data/memberChanges';
import { MealType, Role } from '../src/model/mealPlan';

const OWNER = 'owner';
const OWNER_EMAIL = 'owner@example.com';
const ANN = 'ann';
const ANN_EMAIL = 'ann@example.com';
const BEN = 'ben';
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

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), 'calendars', CAL), {
      ownerUid: OWNER,
      memberUids: [OWNER],
      members: { [OWNER]: { role: 'owner', name: 'Owner', joinedAt: new Date() } },
    });
  });
});

const phone = (uid: string, email: string) =>
  env.authenticatedContext(uid, { email, email_verified: true }).firestore() as unknown as Firestore;
const owner = () => ({ db: phone(OWNER, OWNER_EMAIL), calendarId: CAL, uid: OWNER });
const ann = () => ({ db: phone(ANN, ANN_EMAIL), calendarId: CAL, uid: ANN });

const adminRead = async (p: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), p))).data();
  });
  return data;
};

// Ann joins the owner's calendar through the real invite flow.
async function annJoins(role: Role.Editor | Role.Viewer = Role.Editor) {
  await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, role);
  const [invite] = await findMyInvitesOnServer(phone(ANN, ANN_EMAIL), ANN_EMAIL);
  await acceptInvite(phone(ANN, ANN_EMAIL), { uid: ANN, name: 'Ann' }, invite);
}

describe('changing a role', () => {
  test("the owner changes a member's role, and it takes effect", async () => {
    await annJoins(Role.Editor);
    await planMeal(ann(), { date: DATE, type: MealType.Cook });

    await changeMemberRole(owner(), ANN, Role.Viewer);
    expect(await adminRead(`calendars/${CAL}`)).toMatchObject({
      memberUids: [OWNER, ANN],
      members: { [ANN]: { role: 'viewer', name: 'Ann' } },
    });
    await expect(planMeal(ann(), { date: '2027-01-13', type: MealType.Cook })).rejects.toBeDefined();

    await changeMemberRole(owner(), ANN, Role.Editor);
    await planMeal(ann(), { date: '2027-01-13', type: MealType.Cook });
  });

  test("the owner's own role is never changed, and nobody else changes roles", async () => {
    await annJoins(Role.Editor);
    await expect(changeMemberRole(owner(), OWNER, Role.Editor)).rejects.toBeDefined();
    await expect(changeMemberRole(ann(), ANN, Role.Viewer)).rejects.toBeDefined();
    expect(await adminRead(`calendars/${CAL}`)).toMatchObject({
      members: { [OWNER]: { role: 'owner' }, [ANN]: { role: 'editor' } },
    });
  });

  test('changing the role of someone who is not a member adds nobody', async () => {
    await expect(changeMemberRole(owner(), BEN, Role.Viewer)).rejects.toBeDefined();
    expect((await adminRead(`calendars/${CAL}`))?.members).not.toHaveProperty(BEN);
  });
});

describe('stopping sharing', () => {
  test('the owner removes a member and cancels their invite; their meals stay', async () => {
    await annJoins();
    await planMeal(ann(), { date: DATE, type: MealType.EatOut });

    await stopSharing(owner(), ANN);
    const calendar = await adminRead(`calendars/${CAL}`);
    expect(calendar?.memberUids).toEqual([OWNER]);
    expect(calendar?.members).not.toHaveProperty(ANN);
    expect(await adminRead(`invites/${CAL}_${ANN_EMAIL}`)).toMatchObject({ status: 'cancelled', acceptedBy: ANN });
    expect(await adminRead(`calendars/${CAL}/meals/${DATE}_${ANN}`)).toMatchObject({ ownerUid: ANN });
    await expect(planMeal(ann(), { date: '2027-01-13', type: MealType.Cook })).rejects.toBeDefined();
  });

  test('the owner can invite them again, and they can join again', async () => {
    await annJoins(Role.Editor);
    await stopSharing(owner(), ANN);
    await annJoins(Role.Viewer);
    expect((await adminRead(`calendars/${CAL}`))?.members).toMatchObject({ [ANN]: { role: 'viewer' } });
  });

  test('a member with no invite on record is still removed', async () => {
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), 'calendars', CAL), {
        ownerUid: OWNER,
        memberUids: [OWNER, ANN],
        members: {
          [OWNER]: { role: 'owner', name: 'Owner', joinedAt: new Date() },
          [ANN]: { role: 'editor', name: 'Ann', joinedAt: new Date() },
        },
      });
    });
    await stopSharing(owner(), ANN);
    expect((await adminRead(`calendars/${CAL}`))?.memberUids).toEqual([OWNER]);
  });

  test('only the owner stops sharing, and never with themselves', async () => {
    await annJoins();
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(
        doc(admin.firestore(), 'calendars', CAL),
        { memberUids: [OWNER, ANN, BEN], members: { [BEN]: { role: 'viewer', name: 'Ben', joinedAt: new Date() } } },
        { merge: true },
      );
    });
    await expect(stopSharing(owner(), OWNER)).rejects.toBeDefined();
    await expect(stopSharing(ann(), BEN)).rejects.toBeDefined();
    expect((await adminRead(`calendars/${CAL}`))?.memberUids).toEqual([OWNER, ANN, BEN]);
  });
});

describe('leaving', () => {
  test('a member leaves; their invite stays used up and their meals stay', async () => {
    await annJoins(Role.Viewer);
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), 'calendars', CAL, 'meals', `${DATE}_${ANN}`), {
        date: DATE,
        ownerUid: ANN,
      });
    });

    await leaveCalendar(ann());
    expect((await adminRead(`calendars/${CAL}`))?.memberUids).toEqual([OWNER]);
    expect(await adminRead(`invites/${CAL}_${ANN_EMAIL}`)).toMatchObject({ status: 'accepted' });
    expect(await adminRead(`calendars/${CAL}/meals/${DATE}_${ANN}`)).toBeDefined();
    expect(await findMyInvitesOnServer(phone(ANN, ANN_EMAIL), ANN_EMAIL)).toEqual([]);
  });

  test('the owner cannot leave their own calendar', async () => {
    await expect(leaveCalendar(owner())).rejects.toBeDefined();
    expect((await adminRead(`calendars/${CAL}`))?.memberUids).toEqual([OWNER]);
  });

  test("after leaving, the next time the app opens it starts the member's own calendar", async () => {
    await annJoins();
    await leaveCalendar(ann());

    const states: CalendarState[] = [];
    const ready = new Promise<CalendarState>((resolve) => {
      const stop = watchMyCalendar(
        firestoreCalendarDeps(phone(ANN, ANN_EMAIL), async () => true),
        { uid: ANN, email: ANN_EMAIL },
        () => 'Ann',
        (state) => {
          states.push(state);
          if (state.status === 'ready') {
            stop();
            resolve(state);
          }
        },
      );
    });
    expect(await ready).toEqual({ status: 'ready', calendarId: ANN });
  });
});
