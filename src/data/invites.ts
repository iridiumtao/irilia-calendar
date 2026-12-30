import {
  arrayUnion,
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type FirestoreError,
  type QueryDocumentSnapshot,
  type Unsubscribe,
  type WriteBatch,
} from '@react-native-firebase/firestore';
import { InviteStatus, Role, type Invite, type InviteCode, type InviteEntry } from '../model/mealPlan';
import type { CalendarContext } from './context';
import { dropCutEmoji } from './text';

// Inviting by email and accepting, with that email (ADR-0006) or with the invite's code (ADR-0010).
// Security Rules are in firestore.rules and tested in test/sharing.test.ts and
// test/inviteCodes.test.ts. Invites are read and accepted online: Security Rules check the invitee's
// sign-in token, and the invitee cannot read the calendar before joining.

// Emails are stored and compared in lowercase; Security Rules lowercase the sign-in email too.
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// A fixed id, so Security Rules can read the invite while checking a join.
export const inviteId = (calendarId: string, email: string) => `${calendarId}_${normalizeEmail(email)}`;

const invites = (db: Firestore) => collection(db, 'invites');
const inviteCodes = (db: Firestore) => collection(db, 'inviteCodes');

const toEntry = (snapshot: QueryDocumentSnapshot): InviteEntry => ({
  ...(snapshot.data({ serverTimestamps: 'estimate' }) as Invite),
  id: snapshot.id,
});

const pendingTo = (db: Firestore, email: string) =>
  query(invites(db), where('email', '==', normalizeEmail(email)), where('status', '==', InviteStatus.Pending));

// The owner invites someone, or invites them again: a fresh pending invite replaces the old one,
// with the new role. ownerEmail is the owner's verified sign-in email; the invitee sees it as who the
// invite is from. Rejected while the person who accepted this invite is still a member. code is a new
// one from inviteCodeFrom; any earlier code for this invite stops working.
export function inviteByEmail(
  owner: CalendarContext,
  ownerEmail: string,
  email: string,
  role: Role.Editor | Role.Viewer,
  code: string,
): Promise<void> {
  const invitee = normalizeEmail(email);
  const shared = {
    calendarId: owner.calendarId,
    email: invitee,
    role,
    invitedByEmail: normalizeEmail(ownerEmail),
    createdAt: serverTimestamp(),
  };
  const batch = writeBatch(owner.db);
  batch.set(doc(invites(owner.db), inviteId(owner.calendarId, invitee)), {
    ...shared,
    invitedBy: owner.uid,
    status: InviteStatus.Pending,
  });
  batch.set(doc(inviteCodes(owner.db), code), shared);
  return batch.commit();
}

// The owner withdraws an invite. Invites are never deleted.
export function cancelInvite(db: Firestore, calendarId: string, email: string): Promise<void> {
  return updateDoc(doc(invites(db), inviteId(calendarId, email)), { status: InviteStatus.Cancelled });
}

// The owner's list of their calendar's invites, in every status.
export function listenCalendarInvites(
  db: Firestore,
  calendarId: string,
  onChange: (invites: InviteEntry[]) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  return onSnapshot(
    query(invites(db), where('calendarId', '==', calendarId)),
    (snapshot) => onChange(snapshot.docs.map(toEntry)),
    onError,
  );
}

// The invite waiting to be accepted, with its code to pass on. code is null for an invite made before
// codes existed, or until the codes arrive.
export type PendingInvite = { email: string; code: string | null };

// The owner's latest pending invite, or null when there is none.
export function listenPendingInvite(
  db: Firestore,
  calendarId: string,
  onChange: (pending: PendingInvite | null) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  let sent: InviteEntry[] | null = null;
  let codes: (InviteCode & { code: string })[] = [];
  const millis = (at: Invite['createdAt'] | null) => at?.toMillis() ?? 0;
  const report = () => {
    if (sent === null) return;
    const latest = sent
      .filter((invite) => invite.status === InviteStatus.Pending)
      .sort((a, b) => millis(b.createdAt) - millis(a.createdAt))[0];
    if (!latest) return onChange(null);
    // The same moment means the same batch: an earlier code for this email no longer works.
    const current = codes.find((c) => c.email === latest.email && millis(c.createdAt) === millis(latest.createdAt));
    onChange({ email: latest.email, code: current?.code ?? null });
  };
  const stopInvites = listenCalendarInvites(
    db,
    calendarId,
    (list) => {
      sent = list;
      report();
    },
    onError,
  );
  const stopCodes = onSnapshot(
    query(inviteCodes(db), where('calendarId', '==', calendarId)),
    (snapshot) => {
      codes = snapshot.docs.map((d) => ({
        ...(d.data({ serverTimestamps: 'estimate' }) as InviteCode),
        code: d.id,
      }));
      report();
    },
    onError,
  );
  return () => {
    stopInvites();
    stopCodes();
  };
}

// Pending invites to the signed-in user's email, readable before the email is verified so the app
// can ask them to verify it. fromServer is false while the list may still be incomplete.
export function listenMyInvites(
  db: Firestore,
  email: string,
  onChange: (state: { invites: InviteEntry[]; fromServer: boolean }) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  // Metadata changes too, so fromServer turns true even when the server's list matches the cache.
  return onSnapshot(
    pendingTo(db, email),
    { includeMetadataChanges: true },
    (snapshot) => onChange({ invites: snapshot.docs.map(toEntry), fromServer: !snapshot.metadata.fromCache }),
    onError,
  );
}

// Asks the server, so an empty answer means there are no pending invites, not that the cache is empty.
export async function findMyInvitesOnServer(db: Firestore, email: string): Promise<InviteEntry[]> {
  return (await getDocsFromServer(pendingTo(db, email))).docs.map(toEntry);
}

// The invite a code belongs to, or null when no code like it works: mistyped, already used, cancelled
// or replaced. Security Rules refuse all of these alike. Any other failure, e.g. offline, throws.
// code comes from normalizeInviteCode.
export async function findInviteByCode(db: Firestore, code: string): Promise<InviteEntry | null> {
  try {
    const snapshot = await getDocFromServer(doc(inviteCodes(db), code));
    if (!snapshot.exists()) return null;
    const found = snapshot.data() as InviteCode;
    return {
      ...found,
      id: inviteId(found.calendarId, found.email),
      invitedBy: found.calendarId, // a calendar's id is its owner's uid, and only the owner invites
      status: InviteStatus.Pending,
      code,
    };
  } catch (error) {
    // 'permission-denied', which React Native Firebase prefixes with 'firestore/'.
    if (String((error as { code?: unknown }).code).endsWith('permission-denied')) return null;
    throw error;
  }
}

// Adds the user to the invite's calendar with the invited role, and marks the invite accepted. Both
// must be in one batch, so an invite works once.
export function addJoin(batch: WriteBatch, db: Firestore, me: { uid: string; name: string }, invite: InviteEntry) {
  batch.update(doc(db, 'calendars', invite.calendarId), {
    memberUids: arrayUnion(me.uid),
    [`members.${me.uid}`]: {
      role: invite.role,
      name: dropCutEmoji(me.name),
      joinedAt: serverTimestamp(),
      // Security Rules read the code from here. It no longer works once the batch is saved.
      ...(invite.code ? { inviteCode: invite.code } : {}),
    },
  });
  batch.update(doc(invites(db), invite.id), { status: InviteStatus.Accepted, acceptedBy: me.uid });
}

// Joins the invite's calendar. Without a code it needs a verified email: refresh the sign-in after the
// user verifies it, or Security Rules still see the old token. Once joined, the "my calendars" listener
// sees the calendar and, as the one joined last, it opens (ADR-0006).
export function acceptInvite(
  db: Firestore,
  me: { uid: string; name: string },
  invite: InviteEntry,
): Promise<void> {
  const batch = writeBatch(db);
  addJoin(batch, db, me, invite);
  return batch.commit();
}
