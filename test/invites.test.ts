/// <reference types="node" />
// Phase 2 invite data functions (src/data/invites.ts) and the first sign-in with an invite waiting
// (ADR-0006), against the Firestore emulator with the product rules. The rules themselves are tested
// in sharing.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from '@react-native-firebase/firestore';
import { disableNetwork, doc, enableNetwork, getDoc, setDoc } from 'firebase/firestore';
import { watchMyCalendar, type CalendarState, type MyCalendarDeps } from '../src/calendar/myCalendar';
import { firestoreCalendarDeps } from '../src/data/calendars';
import {
  acceptInvite,
  cancelInvite,
  findMyInvitesOnServer,
  inviteByEmail,
  listenCalendarInvites,
  listenMyInvites,
} from '../src/data/invites';
import { newCode } from './newCode';
import { InviteStatus, Role, type InviteEntry } from '../src/model/mealPlan';

const OWNER = 'owner';
const OWNER_EMAIL = 'owner@example.com';
const ANN = 'ann';
const ANN_EMAIL = 'ann@example.com';
const CAL = OWNER;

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

const phone = (uid: string, email: string, verified = true) =>
  env.authenticatedContext(uid, { email, email_verified: verified }).firestore() as unknown as Firestore;
const owner = () => ({ db: phone(OWNER, OWNER_EMAIL), calendarId: CAL, uid: OWNER });

const adminRead = async (p: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), p))).data();
  });
  return data;
};

// Resolves with the first value a listener reports that matches.
function firstMatch<T>(
  listen: (onChange: (value: T) => void, onError: (e: unknown) => void) => () => void,
  match: (value: T) => boolean,
) {
  return new Promise<T>((resolve, reject) => {
    const stop = listen(
      (value) => {
        if (!match(value)) return;
        stop();
        resolve(value);
      },
      reject,
    );
  });
}

describe('invite data functions', () => {
  test('the owner invites by email, stored lowercase under its fixed id', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, '  Ann@Example.com ', Role.Editor, newCode());
    expect(await adminRead(`invites/${CAL}_${ANN_EMAIL}`)).toMatchObject({
      calendarId: CAL,
      email: ANN_EMAIL,
      role: 'editor',
      invitedBy: OWNER,
      invitedByEmail: OWNER_EMAIL,
      status: 'pending',
    });
  });

  test("the owner sees their calendar's invites, and the invitee sees pending invites to their email", async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Viewer, newCode());
    const ownerList = await firstMatch<InviteEntry[]>(
      (onChange, onError) => listenCalendarInvites(phone(OWNER, OWNER_EMAIL), CAL, onChange, onError),
      (list) => list.length > 0,
    );
    expect(ownerList).toMatchObject([{ id: `${CAL}_${ANN_EMAIL}`, email: ANN_EMAIL, role: 'viewer' }]);

    // Before verifying their email too, so the app can ask them to verify it.
    const mine = await firstMatch<{ invites: InviteEntry[]; fromServer: boolean }>(
      (onChange, onError) => listenMyInvites(phone(ANN, ANN_EMAIL, false), 'ANN@example.com', onChange, onError),
      (s) => s.fromServer,
    );
    expect(mine.invites).toMatchObject([{ calendarId: CAL, invitedByEmail: OWNER_EMAIL, role: 'viewer' }]);
  });

  test('accepting adds the invitee with the invited role and uses up the invite', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Editor, newCode());
    const annDb = phone(ANN, ANN_EMAIL);
    const [invite] = await findMyInvitesOnServer(annDb, ANN_EMAIL);
    await acceptInvite(annDb, { uid: ANN, name: 'Ann' }, invite);

    const calendar = await adminRead(`calendars/${CAL}`);
    expect(calendar?.memberUids).toEqual([OWNER, ANN]);
    expect(calendar?.members).toMatchObject({ [ANN]: { role: 'editor', name: 'Ann' } });
    expect(await adminRead(`invites/${invite.id}`)).toMatchObject({ status: 'accepted', acceptedBy: ANN });
    expect(await findMyInvitesOnServer(annDb, ANN_EMAIL)).toEqual([]);
  });

  test('a cancelled invite is no longer pending and cannot be accepted', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Editor, newCode());
    const annDb = phone(ANN, ANN_EMAIL);
    const [invite] = await findMyInvitesOnServer(annDb, ANN_EMAIL);
    await cancelInvite(phone(OWNER, OWNER_EMAIL), CAL, 'Ann@example.com');

    expect(await findMyInvitesOnServer(annDb, ANN_EMAIL)).toEqual([]);
    await expect(acceptInvite(annDb, { uid: ANN, name: 'Ann' }, invite)).rejects.toBeDefined();
    expect((await adminRead(`calendars/${CAL}`))?.memberUids).toEqual([OWNER]);
  });

  test('the invitee list reports the server even when it matches what the cache already had', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Viewer, newCode());
    const annDb = phone(ANN, ANN_EMAIL);
    // A first listener keeps the invite in the cache. Offline, a second listener gets it from the
    // cache; back online the server's list is the same, so only metadata changes.
    const stopFirst = listenMyInvites(annDb, ANN_EMAIL, () => {}, () => {});
    await findMyInvitesOnServer(annDb, ANN_EMAIL);
    await disableNetwork(annDb as never);
    const seen: boolean[] = [];
    const confirmed = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 3000);
      const stop = listenMyInvites(annDb, ANN_EMAIL, (s) => {
        seen.push(s.fromServer);
        if (!s.fromServer) return;
        clearTimeout(timer);
        stop();
        resolve(true);
      }, () => {});
    });
    await new Promise((r) => setTimeout(r, 200));
    await enableNetwork(annDb as never);
    const result = await confirmed;
    stopFirst();
    expect(seen[0]).toBe(false);
    expect(result).toBe(true);
  });

  test('inviting again after a cancel makes a fresh pending invite with the new role', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Editor, newCode());
    await cancelInvite(phone(OWNER, OWNER_EMAIL), CAL, ANN_EMAIL);
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Viewer, newCode());
    expect(await adminRead(`invites/${CAL}_${ANN_EMAIL}`)).toMatchObject({ status: 'pending', role: 'viewer' });
  });
});

describe('first sign-in with an invite waiting', () => {
  function watch(deps: MyCalendarDeps) {
    const states: CalendarState[] = [];
    const waiters: Array<{ match: (s: CalendarState) => boolean; resolve: (s: CalendarState) => void }> = [];
    const stop = watchMyCalendar(deps, { uid: ANN, email: ANN_EMAIL }, () => 'Ann', (state) => {
      states.push(state);
      waiters.filter((w) => w.match(state)).forEach((w) => w.resolve(state));
    });
    const until = (match: (s: CalendarState) => boolean) =>
      new Promise<CalendarState>((resolve) => {
        const seen = states.find(match);
        if (seen) resolve(seen);
        else waiters.push({ match, resolve });
      });
    return { stop, until };
  }

  test('waits for the invitee; accepting opens the shared calendar and creates no calendar of their own', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Editor, newCode());
    const w = watch(firestoreCalendarDeps(phone(ANN, ANN_EMAIL), async () => true));
    const invited = await w.until((s) => s.status === 'invited');
    if (invited.status !== 'invited') throw new Error('not invited');
    expect(invited.invites).toMatchObject([{ calendarId: CAL, invitedByEmail: OWNER_EMAIL }]);

    await invited.accept(invited.invites[0]);
    expect(await w.until((s) => s.status === 'ready')).toEqual({ status: 'ready', calendarId: CAL });
    w.stop();
    expect(await adminRead(`calendars/${ANN}`)).toBeUndefined();
  });

  test('starting their own calendar instead creates it and leaves the invite pending', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Editor, newCode());
    const w = watch(firestoreCalendarDeps(phone(ANN, ANN_EMAIL), async () => true));
    const invited = await w.until((s) => s.status === 'invited');
    if (invited.status !== 'invited') throw new Error('not invited');

    invited.startOwnCalendar();
    expect(await w.until((s) => s.status === 'ready')).toEqual({ status: 'ready', calendarId: ANN });
    w.stop();
    expect((await adminRead(`invites/${CAL}_${ANN_EMAIL}`))?.status).toBe(InviteStatus.Pending);
  });

  test('after the owner resends with another role, a rejected accept shows the current invite, which works', async () => {
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Editor, newCode());
    const w = watch(firestoreCalendarDeps(phone(ANN, ANN_EMAIL), async () => true));
    const invited = await w.until((s) => s.status === 'invited');
    if (invited.status !== 'invited') throw new Error('not invited');

    await cancelInvite(phone(OWNER, OWNER_EMAIL), CAL, ANN_EMAIL);
    await inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, Role.Viewer, newCode());
    await expect(invited.accept(invited.invites[0])).rejects.toBeDefined();

    const refreshed = await w.until((s) => s.status === 'invited' && s !== invited);
    if (refreshed.status !== 'invited') throw new Error('not invited');
    expect(refreshed.invites).toMatchObject([{ role: 'viewer' }]);
    await refreshed.accept(refreshed.invites[0]);
    expect(await w.until((s) => s.status === 'ready')).toEqual({ status: 'ready', calendarId: CAL });
    w.stop();
    expect((await adminRead(`calendars/${CAL}`))?.members).toMatchObject({ [ANN]: { role: 'viewer' } });
  });
});
