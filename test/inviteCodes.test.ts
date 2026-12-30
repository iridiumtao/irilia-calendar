/// <reference types="node" />
// Joining with an invite code (ADR-0010): the rules for inviteCodes/{code} and the data functions,
// against the Firestore emulator with the product rules.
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
  arrayUnion,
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
  writeBatch,
} from 'firebase/firestore';
import {
  acceptInvite,
  cancelInvite,
  findInviteByCode,
  findMyInvitesOnServer,
  inviteByEmail,
  listenPendingInvite,
  type PendingInvite,
} from '../src/data/invites';
import { DEFAULT_MEMBER_NAME } from '../src/calendar/myCalendar';
import { leaveCalendar, renameMe } from '../src/data/memberChanges';
import { switchToInvitedCalendar } from '../src/data/switchCalendar';
import { Role } from '../src/model/mealPlan';

const OWNER = 'owner';
const OWNER_EMAIL = 'owner@example.com';
const ANN = 'ann';
const ANN_EMAIL = 'ann@example.com'; // the invited email
const RELAY = 'relay@privaterelay.example.com'; // what Ann really signed in with
const CAT = 'cat';
const CAL = OWNER;
const CODE = 'K7mQ29xRTb';
const CODE2 = 'ZZZZZ22222';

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

const calendarOf = (uid: string) => ({
  ownerUid: uid,
  memberUids: [uid],
  members: { [uid]: { role: 'owner', name: uid, joinedAt: new Date() } },
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), 'calendars', CAL), calendarOf(OWNER));
  });
});

type WebDb = Parameters<typeof collection>[0];
const signIn = (uid: string, email: string | null, verified = true) =>
  env
    .authenticatedContext(uid, email ? { email, email_verified: verified } : {})
    .firestore() as unknown as Firestore & WebDb;
const ownerDb = () => signIn(OWNER, OWNER_EMAIL);
const owner = () => ({ db: ownerDb(), calendarId: CAL, uid: OWNER });
const ann = () => signIn(ANN, RELAY, false);
const invite = (code = CODE, role: Role.Editor | Role.Viewer = Role.Editor) =>
  inviteByEmail(owner(), OWNER_EMAIL, ANN_EMAIL, role, code);

const adminRead = async (p: string) => {
  let data: Record<string, any> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), p))).data();
  });
  return data;
};

const find = async (db: Firestore, code = CODE) => {
  const found = await findInviteByCode(db, code);
  if (!found) throw new Error('code not found');
  return found;
};

describe('joining with a code', () => {
  test('a guest joins with the placeholder name, and the owner sees their name once they sign up', async () => {
    await invite();
    const guest = signIn('guest', null);
    await acceptInvite(guest, { uid: 'guest', name: DEFAULT_MEMBER_NAME }, await find(guest));
    // Linking an email keeps the uid (ADR-0011).
    const signedUp = signIn('guest', 'gia@example.com', false);
    await renameMe({ db: signedUp, calendarId: CAL, uid: 'guest' }, 'Gia');
    const seen = (await getDoc(doc(ownerDb(), 'calendars', CAL))).data();
    expect(seen).toMatchObject({ memberUids: [OWNER, 'guest'], members: { guest: { name: 'Gia', role: 'editor' } } });
  });

  test('works for someone signed in with another, unverified email, and uses up the invite', async () => {
    await invite();
    const db = ann();
    const found = await find(db);
    expect(found).toMatchObject({ calendarId: CAL, role: 'editor', invitedByEmail: OWNER_EMAIL, code: CODE });
    await acceptInvite(db, { uid: ANN, name: 'Ann' }, found);

    const calendar = await adminRead(`calendars/${CAL}`);
    expect(calendar?.memberUids).toEqual([OWNER, ANN]);
    expect(calendar?.members[ANN]).toMatchObject({ role: 'editor', name: 'Ann' });
    expect(await adminRead(`invites/${CAL}_${ANN_EMAIL}`)).toMatchObject({ status: 'accepted', acceptedBy: ANN });
    expect(await findInviteByCode(signIn(CAT, null), CODE)).toBeNull();
  });

  test('works for someone with no email at all', async () => {
    await invite(CODE, Role.Viewer);
    const db = signIn(ANN, null);
    await acceptInvite(db, { uid: ANN, name: 'Ann' }, await find(db));
    expect((await adminRead(`calendars/${CAL}`))?.members[ANN].role).toBe('viewer');
  });

  test('works once: a second person holding the same code is refused', async () => {
    await invite();
    const catDb = signIn(CAT, 'cat@example.com');
    const forCat = await find(catDb);
    const db = ann();
    await acceptInvite(db, { uid: ANN, name: 'Ann' }, await find(db));
    await assertFails(acceptInvite(catDb, { uid: CAT, name: 'Cat' }, forCat));
  });

  test('stops working once the invited email accepts instead', async () => {
    await invite();
    const catDb = signIn(CAT, 'cat@example.com');
    const forCat = await find(catDb);
    const db = signIn(ANN, ANN_EMAIL);
    const [byEmail] = await findMyInvitesOnServer(db, ANN_EMAIL);
    await acceptInvite(db, { uid: ANN, name: 'Ann' }, byEmail);
    expect(await findInviteByCode(catDb, CODE)).toBeNull();
    await assertFails(acceptInvite(catDb, { uid: CAT, name: 'Cat' }, forCat));
  });

  test('stops working once the owner cancels', async () => {
    await invite();
    const db = ann();
    const found = await find(db);
    await cancelInvite(ownerDb(), CAL, ANN_EMAIL);
    expect(await findInviteByCode(db, CODE)).toBeNull();
    await assertFails(acceptInvite(db, { uid: ANN, name: 'Ann' }, found));
  });

  test('inviting again replaces the code', async () => {
    await invite();
    const db = ann();
    const old = await find(db);
    await cancelInvite(ownerDb(), CAL, ANN_EMAIL);
    await invite(CODE2);
    expect(await findInviteByCode(db, CODE)).toBeNull();
    await assertFails(acceptInvite(db, { uid: ANN, name: 'Ann' }, old));
    await assertSucceeds(acceptInvite(db, { uid: ANN, name: 'Ann' }, await find(db, CODE2)));
  });

  test('someone who left cannot come back with the used code', async () => {
    await invite();
    const db = ann();
    const found = await find(db);
    await acceptInvite(db, { uid: ANN, name: 'Ann' }, found);
    await leaveCalendar({ db, calendarId: CAL, uid: ANN });
    await assertFails(acceptInvite(db, { uid: ANN, name: 'Ann' }, found));
  });

  test('refuses another role than the invited one', async () => {
    await invite(CODE, Role.Viewer);
    const db = ann();
    const found = await find(db);
    await assertFails(acceptInvite(db, { uid: ANN, name: 'Ann' }, { ...found, role: Role.Editor }));
  });

  test('refuses a wrong code, a malformed one, and joining without using up the invite', async () => {
    await invite();
    const db = ann();
    const found = await find(db);
    for (const code of [CODE2, '', 'x', `${CODE}/a/b`]) {
      await assertFails(acceptInvite(db, { uid: ANN, name: 'Ann' }, { ...found, code: code || ' ' }));
    }
    await assertFails(
      updateDoc(doc(db, 'calendars', CAL), {
        memberUids: arrayUnion(ANN),
        [`members.${ANN}`]: { role: 'editor', name: 'Ann', joinedAt: serverTimestamp(), inviteCode: CODE },
      }),
    );
    // Nor marking the invite used without joining.
    await assertFails(updateDoc(doc(db, 'invites', found.id), { status: 'accepted', acceptedBy: ANN }));
  });

  test('refuses a code of another calendar', async () => {
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore(), 'calendars', CAT), calendarOf(CAT));
    });
    await inviteByEmail(
      { db: signIn(CAT, 'cat@example.com'), calendarId: CAT, uid: CAT }, 'cat@example.com', ANN_EMAIL, Role.Editor, CODE2,
    );
    await invite();
    const db = ann();
    const found = await find(db);
    await assertFails(acceptInvite(db, { uid: ANN, name: 'Ann' }, { ...found, code: CODE2 }));
  });

  test('a member cannot use up an invite meant for someone else', async () => {
    await invite();
    const db = ann();
    await acceptInvite(db, { uid: ANN, name: 'Ann' }, await find(db));
    await inviteByEmail(owner(), OWNER_EMAIL, 'cat@example.com', Role.Editor, CODE2);
    await assertFails(
      updateDoc(doc(db, 'invites', `${CAL}_cat@example.com`), { status: 'accepted', acceptedBy: ANN }),
    );
  });
});

describe('who can see and write codes', () => {
  test('an unverified account with the invited email sees the invite but cannot get its code', async () => {
    await invite();
    const db = signIn(CAT, ANN_EMAIL, false);
    const [found] = await findMyInvitesOnServer(db, ANN_EMAIL);
    expect(JSON.stringify(found)).not.toContain(CODE);
    await assertFails(getDocs(collection(db, 'inviteCodes')));
    await assertFails(getDocs(query(collection(db, 'inviteCodes'), where('calendarId', '==', CAL))));
    await assertFails(getDocs(query(collection(db, 'inviteCodes'), where('email', '==', ANN_EMAIL))));
    await assertFails(acceptInvite(db, { uid: CAT, name: 'Cat' }, found));
  });

  test('signed out, a code cannot be read; an unknown code is simply not found', async () => {
    await invite();
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'inviteCodes', CODE)));
    expect(await findInviteByCode(ann(), CODE2)).toBeNull();
  });

  test('being offline is an error, not an unknown code', async () => {
    const failing = signIn('offline', null);
    await disableNetwork(failing as never);
    await expect(findInviteByCode(failing, CODE)).rejects.toBeDefined();
  });

  test('only the owner makes a code, only together with its invite, and never changes it', async () => {
    const code = (over: object = {}) => ({
      calendarId: CAL, email: ANN_EMAIL, role: 'editor', invitedByEmail: OWNER_EMAIL, createdAt: serverTimestamp(), ...over,
    });
    await invite();
    // A code for an invite that was made earlier, by the owner or by the invitee.
    await assertFails(setDoc(doc(ownerDb(), 'inviteCodes', CODE2), code()));
    await assertFails(setDoc(doc(signIn(ANN, ANN_EMAIL), 'inviteCodes', CODE2), code()));
    // Changing or deleting one.
    await assertFails(updateDoc(doc(ownerDb(), 'inviteCodes', CODE), { role: 'viewer' }));
    await assertFails(deleteDoc(doc(ownerDb(), 'inviteCodes', CODE)));

    const withInvite = (id: string, over: object) => {
      const db = ownerDb();
      const batch = writeBatch(db);
      batch.set(doc(db, 'invites', `${CAL}_${ANN_EMAIL}`), {
        calendarId: CAL, email: ANN_EMAIL, role: 'editor', invitedBy: OWNER, invitedByEmail: OWNER_EMAIL,
        status: 'pending', createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'inviteCodes', id), code(over));
      return batch.commit();
    };
    await assertFails(withInvite('SHORT', {}));
    // Characters that look alike are not in base57.
    for (const c of ['0', '1', 'I', 'O', 'l']) await assertFails(withInvite(`K7mQ29xRT${c}`, {}));
    await assertFails(withInvite(CODE2, { role: 'viewer' }));
    await assertFails(withInvite(CODE2, { invitedByEmail: 'someone@example.com' }));
    await assertFails(withInvite(CODE2, { extra: 1 }));
    await assertFails(withInvite(CODE, {})); // already taken
    await assertSucceeds(withInvite(CODE2, {}));
  });

  test('the owner gets the pending invite with its current code, then null once cancelled', async () => {
    const db = ownerDb();
    const seen: (PendingInvite | null)[] = [];
    const waiters: (() => void)[] = [];
    const until = (match: (p: PendingInvite | null) => boolean) =>
      new Promise<void>((resolve) => {
        const check = () => {
          if (seen.length > 0 && match(seen[seen.length - 1])) resolve();
          else waiters.push(check);
        };
        check();
      });
    const stop = listenPendingInvite(
      db,
      CAL,
      (p) => {
        seen.push(p);
        waiters.splice(0).forEach((w) => w());
      },
      (e) => { throw e; },
    );
    await invite();
    await until((p) => p?.email === ANN_EMAIL && p.code === CODE);
    await cancelInvite(ownerDb(), CAL, ANN_EMAIL);
    await until((p) => p === null);
    await invite(CODE2);
    await until((p) => p?.code === CODE2);
    stop();
  });
});

test('switching with a code closes the empty calendar the person made by signing up first', async () => {
  await env.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), 'calendars', ANN), calendarOf(ANN));
  });
  await invite();
  const db = ann();
  await switchToInvitedCalendar(db, { uid: ANN, name: 'Ann' }, await find(db), {
    calendarId: ANN, myRole: Role.Owner, memberCount: 1,
  });
  expect((await adminRead(`calendars/${CAL}`))?.memberUids).toEqual([OWNER, ANN]);
  expect((await adminRead(`calendars/${ANN}`))?.closedAt).toBeTruthy();
});
