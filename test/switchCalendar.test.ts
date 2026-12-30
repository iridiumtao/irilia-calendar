/// <reference types="node" />
// Accepting an invite while already in a calendar, and closing one's own calendar (ADR-0006,
// ADR-0007), against the Firestore emulator with the product rules.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { watchMyCalendar, type CalendarState } from '../src/calendar/myCalendar';
import { firestoreCalendarDeps } from '../src/data/calendars';
import { acceptInvite, findMyInvitesOnServer, inviteByEmail } from '../src/data/invites';
import { newCode } from './newCode';
import { leaveCalendar } from '../src/data/memberChanges';
import { OwnCalendarSharedError, switchToInvitedCalendar } from '../src/data/switchCalendar';
import { InviteStatus, Role } from '../src/model/mealPlan';

const MIA = 'mia';
const MIA_EMAIL = 'mia@example.com';
const LEO = 'leo';
const LEO_EMAIL = 'leo@example.com';
const CAT = 'cat';
const CAT_EMAIL = 'cat@example.com';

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

// Mia and Leo each signed up first, so each has their own calendar with only themselves in it.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (admin) => {
    for (const [uid, name] of [[MIA, 'Mia'], [LEO, 'Leo']]) {
      await setDoc(doc(admin.firestore(), 'calendars', uid), {
        ownerUid: uid,
        memberUids: [uid],
        members: { [uid]: { role: 'owner', name, joinedAt: new Date() } },
      });
    }
  });
});

const phone = (uid: string, email: string) =>
  env.authenticatedContext(uid, { email, email_verified: true }).firestore() as unknown as Firestore;
const raw = (db: Firestore) => db as never;
const ctx = (uid: string, email: string, calendarId = uid) => ({ db: phone(uid, email), calendarId, uid });

const adminRead = async (p: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), p))).data();
  });
  return data;
};

const leoInvitesMia = async () => {
  await inviteByEmail(ctx(LEO, LEO_EMAIL), LEO_EMAIL, MIA_EMAIL, Role.Editor, newCode());
  const [invite] = await findMyInvitesOnServer(phone(MIA, MIA_EMAIL), MIA_EMAIL);
  return invite;
};

describe('switching to an invited calendar', () => {
  test('the owner of a calendar of one joins, and their own calendar is closed, not deleted', async () => {
    const invite = await leoInvitesMia();
    await switchToInvitedCalendar(phone(MIA, MIA_EMAIL), { uid: MIA, name: 'Mia' }, invite, {
      calendarId: MIA,
      myRole: Role.Owner,
      memberCount: 1,
    });
    expect((await adminRead(`calendars/${LEO}`))?.memberUids).toEqual([LEO, MIA]);
    expect(await adminRead(`invites/${invite.id}`)).toMatchObject({ status: 'accepted', acceptedBy: MIA });
    const own = await adminRead(`calendars/${MIA}`);
    expect(own?.closedAt).toBeTruthy();
    expect(own?.memberUids).toEqual([MIA]);
  });

  test('when both invited each other, the closed calendar’s invite is cancelled and cannot be used', async () => {
    await inviteByEmail(ctx(MIA, MIA_EMAIL), MIA_EMAIL, LEO_EMAIL, Role.Editor, newCode());
    const invite = await leoInvitesMia();
    await switchToInvitedCalendar(phone(MIA, MIA_EMAIL), { uid: MIA, name: 'Mia' }, invite, {
      calendarId: MIA,
      myRole: Role.Owner,
      memberCount: 1,
    });
    expect((await adminRead(`invites/${MIA}_${LEO_EMAIL}`))?.status).toBe(InviteStatus.Cancelled);
    expect(await findMyInvitesOnServer(phone(LEO, LEO_EMAIL), LEO_EMAIL)).toEqual([]);
  });

  test('nobody can join a closed calendar, even with a pending invite', async () => {
    await inviteByEmail(ctx(MIA, MIA_EMAIL), MIA_EMAIL, CAT_EMAIL, Role.Editor, newCode());
    await updateDoc(doc(raw(phone(MIA, MIA_EMAIL)), 'calendars', MIA), { closedAt: serverTimestamp() });
    const catDb = phone(CAT, CAT_EMAIL);
    const [invite] = await findMyInvitesOnServer(catDb, CAT_EMAIL);
    await assertFails(acceptInvite(catDb, { uid: CAT, name: 'Cat' }, invite));
  });

  test('an owner whose calendar has other members cannot switch', async () => {
    await inviteByEmail(ctx(MIA, MIA_EMAIL), MIA_EMAIL, CAT_EMAIL, Role.Editor, newCode());
    const catDb = phone(CAT, CAT_EMAIL);
    const [catInvite] = await findMyInvitesOnServer(catDb, CAT_EMAIL);
    await acceptInvite(catDb, { uid: CAT, name: 'Cat' }, catInvite);

    const invite = await leoInvitesMia();
    await expect(
      switchToInvitedCalendar(phone(MIA, MIA_EMAIL), { uid: MIA, name: 'Mia' }, invite, {
        calendarId: MIA,
        myRole: Role.Owner,
        memberCount: 2,
      }),
    ).rejects.toBeInstanceOf(OwnCalendarSharedError);
    // Security Rules refuse closing it too.
    await assertFails(updateDoc(doc(raw(phone(MIA, MIA_EMAIL)), 'calendars', MIA), { closedAt: serverTimestamp() }));
  });

  test('an editor of someone else’s calendar leaves it when switching', async () => {
    // Cat joins Mia's calendar, then Leo invites Cat.
    await inviteByEmail(ctx(MIA, MIA_EMAIL), MIA_EMAIL, CAT_EMAIL, Role.Editor, newCode());
    const catDb = phone(CAT, CAT_EMAIL);
    const [fromMia] = await findMyInvitesOnServer(catDb, CAT_EMAIL);
    await acceptInvite(catDb, { uid: CAT, name: 'Cat' }, fromMia);
    await inviteByEmail(ctx(LEO, LEO_EMAIL), LEO_EMAIL, CAT_EMAIL, Role.Viewer, newCode());
    const [fromLeo] = await findMyInvitesOnServer(catDb, CAT_EMAIL);

    await switchToInvitedCalendar(catDb, { uid: CAT, name: 'Cat' }, fromLeo, {
      calendarId: MIA,
      myRole: Role.Editor,
      memberCount: 2,
    });
    expect((await adminRead(`calendars/${MIA}`))?.memberUids).toEqual([MIA]);
    expect((await adminRead(`calendars/${LEO}`))?.memberUids).toEqual([LEO, CAT]);
  });
});

describe('two phones of the same account', () => {
  test('a second phone still showing the old calendar cannot switch to another calendar too', async () => {
    const fromLeo = await leoInvitesMia();
    // Cat has her own calendar and invites Mia as well.
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), 'calendars', CAT), {
        ownerUid: CAT,
        memberUids: [CAT],
        members: { [CAT]: { role: 'owner', name: 'Cat', joinedAt: new Date() } },
      });
    });
    await inviteByEmail(ctx(CAT, CAT_EMAIL), CAT_EMAIL, MIA_EMAIL, Role.Viewer, newCode());
    const fromCat = (await findMyInvitesOnServer(phone(MIA, MIA_EMAIL), MIA_EMAIL)).find((i) => i.calendarId === CAT)!;
    const stale = { calendarId: MIA, myRole: Role.Owner, memberCount: 1 };

    await switchToInvitedCalendar(phone(MIA, MIA_EMAIL), { uid: MIA, name: 'Mia' }, fromLeo, stale);
    await expect(
      switchToInvitedCalendar(phone(MIA, MIA_EMAIL), { uid: MIA, name: 'Mia' }, fromCat, stale),
    ).rejects.toBeDefined();
    expect((await adminRead(`calendars/${CAT}`))?.memberUids).toEqual([CAT]);
    expect((await adminRead(`invites/${fromCat.id}`))?.status).toBe(InviteStatus.Pending);
  });

  test('an invite queued on another phone is refused once the calendar is closed', async () => {
    await updateDoc(doc(raw(phone(MIA, MIA_EMAIL)), 'calendars', MIA), { closedAt: serverTimestamp() });
    await expect(inviteByEmail(ctx(MIA, MIA_EMAIL), MIA_EMAIL, CAT_EMAIL, Role.Editor, newCode())).rejects.toBeDefined();
  });

  test('inviting again to a closed calendar is refused too', async () => {
    await inviteByEmail(ctx(MIA, MIA_EMAIL), MIA_EMAIL, CAT_EMAIL, Role.Editor, newCode());
    await updateDoc(doc(raw(phone(MIA, MIA_EMAIL)), 'calendars', MIA), { closedAt: serverTimestamp() });
    await expect(inviteByEmail(ctx(MIA, MIA_EMAIL), MIA_EMAIL, CAT_EMAIL, Role.Viewer, newCode())).rejects.toBeDefined();
  });
});

describe('closing and reopening Security Rules', () => {
  const mia = () => doc(raw(phone(MIA, MIA_EMAIL)), 'calendars', MIA);

  test('the owner of a calendar of one can close it and open it again', async () => {
    await assertSucceeds(updateDoc(mia(), { closedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(mia(), { closedAt: null }));
  });

  test('a closed calendar cannot be closed again, and an open one cannot be reopened', async () => {
    await assertFails(updateDoc(mia(), { closedAt: null }));
    await assertSucceeds(updateDoc(mia(), { closedAt: serverTimestamp() }));
    await assertFails(updateDoc(mia(), { closedAt: serverTimestamp() }));
  });

  test('closing changes only closedAt, to now', async () => {
    await assertFails(updateDoc(mia(), { closedAt: new Date(2000, 0, 1) }));
    await assertFails(updateDoc(mia(), { closedAt: serverTimestamp(), ownerUid: LEO }));
  });

  test('nobody else can close it', async () => {
    await assertFails(updateDoc(doc(raw(phone(LEO, LEO_EMAIL)), 'calendars', MIA), { closedAt: serverTimestamp() }));
  });
});

describe('after giving up their own calendar', () => {
  test('leaving the joined calendar opens their own one again', async () => {
    const invite = await leoInvitesMia();
    const miaDb = phone(MIA, MIA_EMAIL);
    await switchToInvitedCalendar(miaDb, { uid: MIA, name: 'Mia' }, invite, {
      calendarId: MIA,
      myRole: Role.Owner,
      memberCount: 1,
    });

    const states: CalendarState[] = [];
    const reached = (match: (s: CalendarState) => boolean) =>
      new Promise<void>((resolve) => {
        const timer = setInterval(() => {
          if (states.some(match)) {
            clearInterval(timer);
            resolve();
          }
        }, 50);
      });
    const stop = watchMyCalendar(
      firestoreCalendarDeps(miaDb, async () => true),
      { uid: MIA, email: MIA_EMAIL },
      () => 'Mia',
      (s) => states.push(s),
    );
    await reached((s) => s.status === 'ready' && s.calendarId === LEO);

    await leaveCalendar({ db: miaDb, calendarId: LEO, uid: MIA });
    await reached((s) => s.status === 'ready' && s.calendarId === MIA);
    stop();
    expect((await adminRead(`calendars/${MIA}`))?.closedAt).toBeNull();
  });
});
