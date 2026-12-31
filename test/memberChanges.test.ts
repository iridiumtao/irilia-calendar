/// <reference types="node" />
// Phase 2 changing a member's role, stopping sharing and leaving (src/data/memberChanges.ts),
// against the Firestore emulator with the product rules (ADR-0008). The rules themselves are tested
// in sharing.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { watchMyCalendar, type CalendarState } from '../src/calendar/myCalendar';
import { createMyCalendar, firestoreCalendarDeps } from '../src/data/calendars';
import { acceptInvite, findMyInvitesOnServer, inviteByEmail } from '../src/data/invites';
import { newCode } from './newCode';
import { planMeal } from '../src/data/meals';
import {
  changeMemberRole,
  leaveCalendar,
  renameMe,
  replaceMyListColors,
  setMyListColor,
  setMyPicture,
  stopSharing,
} from '../src/data/memberChanges';
import { MealColor, MealType, MemberPicture, Role } from '../src/model/mealPlan';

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
  await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, role, newCode());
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

describe('changing your own name', () => {
  const update = (db: Firestore, data: Record<string, unknown>) =>
    updateDoc(doc(db as unknown as Parameters<typeof doc>[0], 'calendars', CAL), data);

  test('a guest, whose sign-in has no email, creates a calendar, plans in it and names themselves', async () => {
    const db = env
      .authenticatedContext('guest', { firebase: { sign_in_provider: 'anonymous' } })
      .firestore() as unknown as Firestore;
    const guest = { db, calendarId: 'guest', uid: 'guest' };
    await createMyCalendar(db, 'guest', '成員');
    await planMeal(guest, { date: DATE, type: MealType.Cook });
    await renameMe(guest, 'Mia');
    expect(await adminRead('calendars/guest')).toMatchObject({
      memberUids: ['guest'],
      members: { guest: { role: 'owner', name: 'Mia' } },
    });
  });

  test('every role can, and only the name changes', async () => {
    await annJoins(Role.Viewer);
    await renameMe(owner(), 'Olive');
    await renameMe(ann(), 'Anna');
    expect(await adminRead(`calendars/${CAL}`)).toMatchObject({
      memberUids: [OWNER, ANN],
      members: { [OWNER]: { role: 'owner', name: 'Olive' }, [ANN]: { role: 'viewer', name: 'Anna' } },
    });
  });

  test('it cannot carry anything else: a role, a join time, another member, or a name that is not text', async () => {
    await annJoins(Role.Viewer);
    const mine = `members.${ANN}`;
    const db = ann().db;
    await expect(update(db, { [`${mine}.name`]: 'A', [`${mine}.role`]: 'editor' })).rejects.toBeDefined();
    await expect(update(db, { [`${mine}.name`]: 'A', [`${mine}.joinedAt`]: new Date() })).rejects.toBeDefined();
    await expect(update(db, { [`${mine}.name`]: 'A', [`${mine}.extra`]: 1 })).rejects.toBeDefined();
    await expect(update(db, { [`${mine}.name`]: 'A', [`members.${OWNER}.name`]: 'B' })).rejects.toBeDefined();
    await expect(update(db, { [`members.${OWNER}.name`]: 'B' })).rejects.toBeDefined();
    await expect(update(db, { [`${mine}.name`]: 'A', ownerUid: ANN })).rejects.toBeDefined();
    await expect(update(db, { [`${mine}.name`]: 7 })).rejects.toBeDefined();
  });

  test('someone who is not a member, or no longer is, cannot', async () => {
    await expect(renameMe({ ...owner(), db: phone(BEN, 'ben@example.com'), uid: BEN }, 'Ben')).rejects.toBeDefined();
    await annJoins();
    await stopSharing(owner(), ANN);
    await expect(renameMe(ann(), 'Ann')).rejects.toBeDefined();
    expect((await adminRead(`calendars/${CAL}`))?.memberUids).toEqual([OWNER]);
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

  // The rule side (only the owner removes others) is tested in sharing.test.ts; here a member is
  // already refused when looking up the invite, and the owner's own uid in the client.
  test('a member cannot stop sharing with another member, and the owner never with themselves', async () => {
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

  // One running app: joins at first sign-in, then leaves, or the owner stops sharing.
  // The leave runs on Ann's own phone (annPhone), as in the app: a leave noted on another phone is a
  // removal to this one (ADR-0008).
  async function joinThen(
    leave: (annPhone: Firestore) => Promise<void>,
    after: (s: CalendarState) => boolean = (s) => s.status === 'ready',
  ) {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Editor, newCode());
    const annPhone = phone(ANN, ANN_EMAIL);
    const waiters: Array<{ match: (s: CalendarState) => boolean; resolve: (s: CalendarState) => void }> = [];
    const stop = watchMyCalendar(
      firestoreCalendarDeps(annPhone, async () => true),
      { uid: ANN, email: ANN_EMAIL },
      () => 'Ann',
      (state) => waiters.filter((w) => w.match(state)).forEach((w) => w.resolve(state)),
    );
    const next = (match: (s: CalendarState) => boolean) =>
      new Promise<CalendarState>((resolve) => waiters.push({ match, resolve }));
    try {
      const invited = await next((s) => s.status === 'invited');
      if (invited.status !== 'invited') throw new Error('not invited');
      const shared = next((s) => s.status === 'ready');
      await invited.accept(invited.invites[0]);
      expect(await shared).toEqual({ status: 'ready', calendarId: CAL });

      const afterLeave = next(after);
      await leave(annPhone);
      const state = await afterLeave;
      if (state.status !== 'removed') return state;
      const own = next((s) => s.status === 'ready');
      state.moveOn();
      return await own;
    } finally {
      stop();
    }
  }

  test('after leaving, the running app opens a new calendar of their own', async () => {
    expect(await joinThen((db) => leaveCalendar({ db, calendarId: CAL, uid: ANN }))).toEqual({
      status: 'ready',
      calendarId: ANN,
    });
  });

  test('after the owner stops sharing, the running app stays on it read-only, then moves on to their own', async () => {
    expect(await joinThen(() => stopSharing(owner(), ANN), (s) => s.status === 'removed')).toEqual({
      status: 'ready',
      calendarId: ANN,
    });
  });
});

describe('choosing a picture', () => {
  // A raw write from Ann's phone, for what the app never sends.
  const annWrites = (fields: Record<string, unknown>) =>
    updateDoc(doc(phone(ANN, ANN_EMAIL) as never, 'calendars', CAL), fields);

  test.each([MemberPicture.PlushKomodo, MemberPicture.Iri])('a viewer chooses %s; their name, role and joinedAt stay', async (picture) => {
    await annJoins(Role.Viewer);
    const before = (await adminRead(`calendars/${CAL}`)) as { members: Record<string, object> };

    await setMyPicture(ann(), picture);
    const after = (await adminRead(`calendars/${CAL}`)) as { members: Record<string, object> };
    expect(after.members[ANN]).toEqual({ ...before.members[ANN], picture });
    expect(after.members[OWNER]).toEqual(before.members[OWNER]);
  });

  test('the owner chooses their own picture, and can change it again', async () => {
    await setMyPicture(owner(), MemberPicture.Komodo);
    await setMyPicture(owner(), MemberPicture.Letter);
    expect(await adminRead(`calendars/${CAL}`)).toMatchObject({ members: { [OWNER]: { picture: 'letter' } } });
  });

  test("nobody can change someone else's picture", async () => {
    await annJoins(Role.Editor);
    await expect(annWrites({ [`members.${OWNER}.picture`]: 'komodo' })).rejects.toThrow();
  });

  test('only known pictures are accepted', async () => {
    await annJoins(Role.Editor);
    await expect(annWrites({ [`members.${ANN}.picture`]: 'cat' })).rejects.toThrow();
    await expect(setMyPicture(ann(), 'cat' as MemberPicture)).rejects.toThrow('Not a picture');
  });

  test('the picture cannot carry another change with it', async () => {
    await annJoins(Role.Viewer);
    await expect(annWrites({ [`members.${ANN}.picture`]: 'komodo', [`members.${ANN}.role`]: 'editor' })).rejects.toThrow();
    await expect(annWrites({ [`members.${ANN}.picture`]: 'komodo', [`members.${ANN}.name`]: 'Annie' })).rejects.toThrow();
  });

  test('someone who is not a member cannot add a picture', async () => {
    await expect(setMyPicture(ann(), MemberPicture.Komodo)).rejects.toThrow();
  });
});

describe('choosing your own list backgrounds', () => {
  const annWrites = (fields: Record<string, unknown>) =>
    updateDoc(doc(phone(ANN, ANN_EMAIL) as never, 'calendars', CAL), fields);

  test('a viewer chooses a list colour; the rest of their entry and the owner stay', async () => {
    await annJoins(Role.Viewer);
    const before = (await adminRead(`calendars/${CAL}`)) as { members: Record<string, object> };

    await setMyListColor(ann(), MealColor.Color3, '#abcdef');
    const after = (await adminRead(`calendars/${CAL}`)) as { members: Record<string, object> };
    expect(after.members[ANN]).toEqual({ ...before.members[ANN], listColors: { color3: '#ABCDEF' } });
    expect(after.members[OWNER]).toEqual(before.members[OWNER]);
  });

  test('going back to the shared colours removes them, and Undo puts them back', async () => {
    await setMyListColor(owner(), MealColor.Color2, '#112233');
    await replaceMyListColors(owner(), null);
    expect(((await adminRead(`calendars/${CAL}`)) as { members: Record<string, object> }).members[OWNER]).not.toHaveProperty('listColors');
    await replaceMyListColors(owner(), { [MealColor.Color2]: '#112233', [MealColor.Color5]: '#445566' });
    expect(await adminRead(`calendars/${CAL}`)).toMatchObject({
      members: { [OWNER]: { listColors: { color2: '#112233', color5: '#445566' } } },
    });
  });

  test("nobody can change someone else's list colours", async () => {
    await annJoins(Role.Editor);
    await expect(annWrites({ [`members.${OWNER}.listColors.color2`]: '#112233' })).rejects.toThrow();
  });

  test('only the four list tints, each a #RRGGBB colour', async () => {
    await annJoins(Role.Editor);
    await expect(annWrites({ [`members.${ANN}.listColors.color1`]: '#112233' })).rejects.toThrow();
    await expect(annWrites({ [`members.${ANN}.listColors.color2`]: 'red' })).rejects.toThrow();
    await expect(annWrites({ [`members.${ANN}.listColors`]: 'red' })).rejects.toThrow();
    await expect(setMyListColor(ann(), MealColor.Color2, 'red')).rejects.toThrow('Not a #RRGGBB color');
  });

  test('list colours cannot carry another change with it', async () => {
    await annJoins(Role.Viewer);
    await expect(
      annWrites({ [`members.${ANN}.listColors.color2`]: '#112233', [`members.${ANN}.role`]: 'editor' }),
    ).rejects.toThrow();
  });
});
