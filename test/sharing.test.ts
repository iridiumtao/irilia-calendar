/// <reference types="node" />
// Phase 2 Security Rules: invites, joining, roles, stopping sharing and leaving (ADR-0004,
// ADR-0006, ADR-0008), against
// the Firestore emulator. Writes use the same shapes the Phase 2 data functions will send.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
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

const OWNER = 'owner';
const ANN = 'ann'; // ann@example.com, verified
const BEN = 'ben'; // ben@example.com, not verified
const CAT = 'cat'; // cat@example.com, verified
const STRANGER = 'stranger';
const CAL = OWNER; // the owner's own calendar has their uid as its id
const DATE = '2027-01-12';

const EMAIL: Record<string, string> = {
  [OWNER]: 'owner@example.com',
  [ANN]: 'ann@example.com',
  [BEN]: 'ben@example.com',
  [CAT]: 'cat@example.com',
  [STRANGER]: 'stranger@example.com',
};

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

type Db = ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;

const as = (uid: string, options: { email?: string; verified?: boolean } = {}): Db =>
  env
    .authenticatedContext(uid, {
      email: options.email ?? EMAIL[uid],
      email_verified: options.verified ?? uid !== BEN,
    })
    .firestore();

const inviteId = (email: string, cid = CAL) => `${cid}_${email}`;
const inviteRef = (db: Db, email: string, cid = CAL) => doc(db, 'invites', inviteId(email, cid));
const calRef = (db: Db, cid = CAL) => doc(db, 'calendars', cid);

const newInvite = (email: string, role: string, by = OWNER, cid = CAL) => ({
  calendarId: cid,
  email,
  role,
  invitedBy: by,
  invitedByEmail: EMAIL[by],
  status: 'pending',
  createdAt: serverTimestamp(),
});

const invite = (email: string, role: string) => setDoc(inviteRef(as(OWNER), email), newInvite(email, role));

// Joining: add yourself to the calendar and mark the invite accepted, in one batch (ADR-0006).
function accept(uid: string, options: { role?: string; email?: string; db?: Db; withInvite?: boolean } = {}) {
  const db = options.db ?? as(uid);
  const email = options.email ?? EMAIL[uid];
  const batch = writeBatch(db);
  batch.update(calRef(db), {
    memberUids: arrayUnion(uid),
    [`members.${uid}`]: { role: options.role ?? 'editor', name: uid, joinedAt: serverTimestamp() },
  });
  if (options.withInvite !== false) batch.update(inviteRef(db, email), { status: 'accepted', acceptedBy: uid });
  return batch.commit();
}

// Stopping sharing with someone, or leaving: remove them and cancel their invite (ADR-0008).
function remove(by: string, uid: string, cancelInvite = true) {
  const db = as(by);
  const batch = writeBatch(db);
  batch.update(calRef(db), { memberUids: arrayRemove(uid), [`members.${uid}`]: deleteField() });
  if (cancelInvite) batch.update(inviteRef(db, EMAIL[uid]), { status: 'cancelled' });
  return batch.commit();
}

const setRole = (by: string, uid: string, role: string) =>
  updateDoc(calRef(as(by)), { [`members.${uid}.role`]: role });

const planMealAs = (uid: string, ownerUid = uid) =>
  setDoc(doc(as(uid), 'calendars', CAL, 'meals', `${DATE}_${ownerUid}`), {
    date: DATE,
    ownerUid,
    type: 'self cook',
    backgroundColor: 'color1',
    name: '',
    items: {},
    deletedAt: null,
    deletedBy: null,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

const adminRead = async (p: string) => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (admin) => {
    data = (await getDoc(doc(admin.firestore(), p))).data();
  });
  return data;
};

async function join(uid: string, role = 'editor') {
  await invite(EMAIL[uid], role);
  await accept(uid, { role });
}

describe('inviting', () => {
  test('the owner can invite an editor or a viewer by email', async () => {
    await assertSucceeds(invite(EMAIL[ANN], 'editor'));
    await assertSucceeds(invite(EMAIL[CAT], 'viewer'));
  });

  test('an invite must be pending, from the owner, with its fixed id, a lowercase email and server time', async () => {
    const db = as(OWNER);
    const e = EMAIL[ANN];
    await assertFails(setDoc(inviteRef(db, e), newInvite(e, 'owner')));
    await assertFails(setDoc(inviteRef(db, e), { ...newInvite(e, 'editor'), status: 'accepted' }));
    await assertFails(setDoc(inviteRef(db, e), { ...newInvite(e, 'editor'), invitedBy: ANN }));
    await assertFails(setDoc(inviteRef(db, e), { ...newInvite(e, 'editor'), createdAt: new Date() }));
    await assertFails(setDoc(doc(db, 'invites', 'random-id'), newInvite(e, 'editor')));
    await assertFails(setDoc(inviteRef(db, 'Ann@Example.com'), newInvite('Ann@Example.com', 'editor')));
    await assertFails(setDoc(inviteRef(db, e), { ...newInvite(e, 'editor'), invitedByEmail: 'mom@example.com' }));
    await assertFails(setDoc(inviteRef(db, e), { ...newInvite(e, 'editor'), inviterName: 'Mom' }));
    // Control: the same invite with nothing changed is accepted.
    await assertSucceeds(setDoc(inviteRef(db, e), newInvite(e, 'editor')));
  });

  test('only the owner can invite', async () => {
    await join(ANN, 'editor');
    const db = as(ANN);
    await assertFails(setDoc(inviteRef(db, EMAIL[CAT]), newInvite(EMAIL[CAT], 'editor', ANN)));
    const stranger = as(STRANGER);
    await assertFails(setDoc(inviteRef(stranger, EMAIL[CAT]), newInvite(EMAIL[CAT], 'editor', STRANGER)));
  });

  test('an owner whose email is not verified cannot invite', async () => {
    const db = as(OWNER, { verified: false });
    await assertFails(setDoc(inviteRef(db, EMAIL[ANN]), newInvite(EMAIL[ANN], 'editor')));
  });

  test('accepting records who accepted, and nothing else', async () => {
    await invite(EMAIL[ANN], 'editor');
    const db = as(ANN);
    const acceptWith = (inviteFields: object) => {
      const batch = writeBatch(db);
      batch.update(calRef(db), {
        memberUids: arrayUnion(ANN),
        [`members.${ANN}`]: { role: 'editor', name: 'Ann', joinedAt: serverTimestamp() },
      });
      batch.update(inviteRef(db, EMAIL[ANN]), inviteFields);
      return batch.commit();
    };
    await assertFails(acceptWith({ status: 'accepted', acceptedBy: CAT }));
    await assertFails(acceptWith({ status: 'accepted' }));
    await assertFails(acceptWith({ status: 'accepted', acceptedBy: ANN, role: 'viewer' }));
    await assertSucceeds(acceptWith({ status: 'accepted', acceptedBy: ANN }));
  });

  test('nobody can invite to a calendar they do not own', async () => {
    const db = as(STRANGER);
    await assertFails(setDoc(inviteRef(db, EMAIL[ANN]), newInvite(EMAIL[ANN], 'editor', STRANGER)));
  });

  test('the invitee and the owner can read an invite; others cannot', async () => {
    await invite(EMAIL[ANN], 'editor');
    await assertSucceeds(getDoc(inviteRef(as(ANN), EMAIL[ANN])));
    await assertSucceeds(getDoc(inviteRef(as(OWNER), EMAIL[ANN])));
    await assertFails(getDoc(inviteRef(as(CAT), EMAIL[ANN])));
  });

  test('an invitee finds invites to their email, before their email is verified too', async () => {
    await invite(EMAIL[BEN], 'editor');
    const mine = (uid: string, email: string) =>
      getDocs(query(collection(as(uid), 'invites'), where('email', '==', email), where('status', '==', 'pending')));
    expect((await assertSucceeds(mine(BEN, EMAIL[BEN]))).size).toBe(1);
    await assertFails(mine(CAT, EMAIL[BEN]));
  });

  test("the owner can list their calendar's invites", async () => {
    await invite(EMAIL[ANN], 'editor');
    const list = (uid: string) => getDocs(query(collection(as(uid), 'invites'), where('calendarId', '==', CAL)));
    expect((await assertSucceeds(list(OWNER))).size).toBe(1);
    await assertFails(list(STRANGER));
  });

  test('the owner can cancel a pending invite, and it can no longer be accepted', async () => {
    await invite(EMAIL[ANN], 'editor');
    await assertSucceeds(updateDoc(inviteRef(as(OWNER), EMAIL[ANN]), { status: 'cancelled' }));
    await assertFails(accept(ANN));
  });

  test('invites are never deleted', async () => {
    await invite(EMAIL[ANN], 'editor');
    await assertFails(deleteDoc(inviteRef(as(OWNER), EMAIL[ANN])));
    await assertFails(deleteDoc(inviteRef(as(ANN), EMAIL[ANN])));
  });
});

describe('joining', () => {
  test('a verified invitee joins with the invited role, and can then read the calendar and meals', async () => {
    await invite(EMAIL[ANN], 'viewer');
    await assertSucceeds(accept(ANN, { role: 'viewer' }));
    expect(await adminRead(`calendars/${CAL}`)).toMatchObject({
      memberUids: [OWNER, ANN],
      members: { [ANN]: { role: 'viewer' } },
    });
    expect((await adminRead(`invites/${inviteId(EMAIL[ANN])}`))?.status).toBe('accepted');
    await planMealAs(OWNER);
    await assertSucceeds(getDoc(calRef(as(ANN))));
    await assertSucceeds(getDocs(collection(as(ANN), 'calendars', CAL, 'meals')));
  });

  test('the email in the sign-in token is compared in lowercase', async () => {
    await invite(EMAIL[ANN], 'editor');
    await assertSucceeds(accept(ANN, { db: as(ANN, { email: 'Ann@Example.com' }) }));
  });

  test('an invite can be used only once', async () => {
    await join(ANN);
    await remove(OWNER, ANN, false);
    await assertFails(accept(ANN));
  });

  test('an unverified email cannot join', async () => {
    await invite(EMAIL[BEN], 'editor');
    await assertFails(accept(BEN));
  });

  test("nobody can use someone else's invite", async () => {
    await invite(EMAIL[ANN], 'editor');
    await assertFails(accept(CAT, { email: EMAIL[ANN] }));
  });

  test('joining with a role other than the invite is rejected', async () => {
    await invite(EMAIL[ANN], 'viewer');
    await assertFails(accept(ANN, { role: 'editor' }));
    await assertFails(accept(ANN, { role: 'owner' }));
  });

  test('joining and accepting must happen together', async () => {
    await invite(EMAIL[ANN], 'editor');
    await assertFails(accept(ANN, { withInvite: false }));
    await assertFails(updateDoc(inviteRef(as(ANN), EMAIL[ANN]), { status: 'accepted', acceptedBy: ANN }));
  });

  test('joining adds only yourself, with server time', async () => {
    await invite(EMAIL[ANN], 'editor');
    const db = as(ANN);
    const add = (fields: object) => {
      const batch = writeBatch(db);
      batch.update(calRef(db), fields);
      batch.update(inviteRef(db, EMAIL[ANN]), { status: 'accepted', acceptedBy: ANN });
      return batch.commit();
    };
    const me = { role: 'editor', name: 'Ann', joinedAt: serverTimestamp() };
    await assertFails(add({ memberUids: arrayUnion(ANN, CAT), [`members.${ANN}`]: me, [`members.${CAT}`]: me }));
    await assertFails(add({ memberUids: arrayUnion(ANN), [`members.${ANN}`]: { ...me, joinedAt: new Date() } }));
    await assertFails(add({ memberUids: arrayUnion(ANN), [`members.${ANN}`]: me, ownerUid: ANN }));
    await assertFails(add({ memberUids: arrayUnion(ANN), [`members.${ANN}`]: me, [`members.${OWNER}.role`]: 'viewer' }));
    // Control.
    await assertSucceeds(add({ memberUids: arrayUnion(ANN), [`members.${ANN}`]: me }));
  });

  test('a member cannot be invited again, so leaving does not leave a way back in', async () => {
    await join(ANN, 'viewer');
    const again = () => setDoc(inviteRef(as(OWNER), EMAIL[ANN]), newInvite(EMAIL[ANN], 'editor'));
    await assertFails(again());
    // Cancelling the accepted invite first does not get around it.
    await assertSucceeds(updateDoc(inviteRef(as(OWNER), EMAIL[ANN]), { status: 'cancelled' }));
    await assertFails(again());
    await assertSucceeds(remove(ANN, ANN, false));
    await assertFails(accept(ANN, { role: 'editor' }));
    // Once they are out, the owner can invite them again.
    await assertSucceeds(again());
    await assertSucceeds(accept(ANN, { role: 'editor' }));
  });

  test('the owner can invite again after a cancel, and the person can join again', async () => {
    await join(ANN);
    await assertSucceeds(remove(OWNER, ANN));
    await assertSucceeds(setDoc(inviteRef(as(OWNER), EMAIL[ANN]), newInvite(EMAIL[ANN], 'viewer')));
    await assertSucceeds(accept(ANN, { role: 'viewer' }));
  });
});

describe('roles', () => {
  test('a viewer can read but not write; an editor can write', async () => {
    await join(ANN, 'editor');
    await join(CAT, 'viewer');
    await assertSucceeds(planMealAs(ANN));
    await assertFails(planMealAs(CAT));
    await assertSucceeds(getDocs(collection(as(CAT), 'calendars', CAL, 'meals')));
  });

  test("the owner can change a member's role, and it takes effect", async () => {
    await join(ANN, 'editor');
    await assertSucceeds(setRole(OWNER, ANN, 'viewer'));
    await assertFails(planMealAs(ANN));
    await assertSucceeds(setRole(OWNER, ANN, 'editor'));
    await assertSucceeds(planMealAs(ANN));
  });

  test('only the owner changes roles, and never their own or the calendar owner', async () => {
    await join(ANN, 'editor');
    await join(CAT, 'viewer');
    await assertFails(setRole(ANN, CAT, 'editor'));
    await assertFails(setRole(ANN, ANN, 'owner'));
    await assertFails(setRole(CAT, CAT, 'editor'));
    await assertFails(setRole(OWNER, OWNER, 'viewer'));
    await assertFails(updateDoc(calRef(as(OWNER)), { ownerUid: ANN }));
  });

  test('a role change cannot add someone', async () => {
    await assertFails(
      updateDoc(calRef(as(OWNER)), { [`members.${CAT}`]: { role: 'editor', name: 'Cat', joinedAt: serverTimestamp() } }),
    );
    await assertFails(
      updateDoc(calRef(as(OWNER)), {
        memberUids: arrayUnion(CAT),
        [`members.${CAT}`]: { role: 'editor', name: 'Cat', joinedAt: serverTimestamp() },
      }),
    );
  });

  test('an editor can plan meals for other members, a viewer cannot', async () => {
    await join(ANN, 'editor');
    await join(CAT, 'viewer');
    await assertSucceeds(planMealAs(ANN, CAT));
    await assertSucceeds(planMealAs(ANN, OWNER));
    await assertFails(planMealAs(CAT, ANN));
  });
});

describe('stopping sharing and leaving', () => {
  test('the owner removes a member: they read nothing new, and their meals stay', async () => {
    await join(ANN, 'editor');
    await planMealAs(ANN);
    await assertSucceeds(remove(OWNER, ANN));
    expect((await adminRead(`invites/${inviteId(EMAIL[ANN])}`))?.status).toBe('cancelled');

    await assertFails(getDoc(calRef(as(ANN))));
    await assertFails(getDocs(collection(as(ANN), 'calendars', CAL, 'meals')));
    await assertFails(planMealAs(ANN));
    expect(await adminRead(`calendars/${CAL}/meals/${DATE}_${ANN}`)).toBeDefined();
    // The owner can still edit the removed member's meal.
    await assertSucceeds(
      updateDoc(doc(as(OWNER), 'calendars', CAL, 'meals', `${DATE}_${ANN}`), {
        name: 'Kept',
        updatedBy: OWNER,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  test('a removed member cannot join again with their old invite', async () => {
    await join(ANN);
    await remove(OWNER, ANN);
    await assertFails(accept(ANN));
  });

  test('an editor or a viewer can leave', async () => {
    await join(ANN, 'editor');
    await join(CAT, 'viewer');
    // Leaving keeps the invite accepted, so it cannot be used again either.
    await assertSucceeds(remove(ANN, ANN, false));
    await assertSucceeds(remove(CAT, CAT, false));
    await assertFails(accept(ANN));
  });

  test('members cannot remove others, and the owner cannot be removed or leave', async () => {
    await join(ANN, 'editor');
    await join(CAT, 'viewer');
    await assertFails(remove(ANN, CAT, false));
    await assertFails(remove(CAT, ANN, false));
    await assertFails(remove(ANN, OWNER, false));
    await assertFails(remove(OWNER, OWNER, false));
  });

  test('a removal takes out exactly one member', async () => {
    await join(ANN);
    await join(CAT);
    const db = as(OWNER);
    await assertFails(
      updateDoc(calRef(db), {
        memberUids: arrayRemove(ANN, CAT),
        [`members.${ANN}`]: deleteField(),
        [`members.${CAT}`]: deleteField(),
      }),
    );
    await assertFails(updateDoc(calRef(db), { memberUids: arrayRemove(ANN) }));
    await assertFails(updateDoc(calRef(db), { [`members.${ANN}`]: deleteField() }));
  });

  test('a stranger can change nothing', async () => {
    await join(ANN);
    await assertFails(remove(STRANGER, ANN, false));
    await assertFails(setRole(STRANGER, ANN, 'viewer'));
    await assertFails(getDoc(calRef(as(STRANGER))));
  });
});

describe('three members', () => {
  test('owner, editor and viewer each see the calendar and do only what their role allows', async () => {
    await join(ANN, 'editor');
    await join(CAT, 'viewer');
    await assertSucceeds(planMealAs(OWNER));
    await assertSucceeds(planMealAs(ANN));
    await assertFails(planMealAs(CAT));
    for (const uid of [OWNER, ANN, CAT]) {
      const meals = await assertSucceeds(getDocs(collection(as(uid), 'calendars', CAL, 'meals')));
      expect(meals.size).toBe(2);
      const mine = await assertSucceeds(
        getDocs(query(collection(as(uid), 'calendars'), where('memberUids', 'array-contains', uid))),
      );
      expect(mine.docs.map((d) => d.id)).toEqual([CAL]);
    }
  });
});
