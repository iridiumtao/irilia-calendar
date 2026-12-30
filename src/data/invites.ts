import {
  arrayUnion,
  collection,
  doc,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type FirestoreError,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from '@react-native-firebase/firestore';
import { InviteStatus, Role, type Invite, type InviteEntry } from '../model/mealPlan';
import type { CalendarContext } from './context';
import { dropCutEmoji } from './text';

// Inviting by email and accepting (ADR-0006). Security Rules are in firestore.rules and tested in
// test/sharing.test.ts. Invites are read and accepted online: Security Rules check the invitee's
// sign-in token, and the invitee cannot read the calendar before joining.

// Emails are stored and compared in lowercase; Security Rules lowercase the sign-in email too.
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// A fixed id, so Security Rules can read the invite while checking a join.
export const inviteId = (calendarId: string, email: string) => `${calendarId}_${normalizeEmail(email)}`;

const invites = (db: Firestore) => collection(db, 'invites');

const toEntry = (snapshot: QueryDocumentSnapshot): InviteEntry => ({
  ...(snapshot.data({ serverTimestamps: 'estimate' }) as Invite),
  id: snapshot.id,
});

const pendingTo = (db: Firestore, email: string) =>
  query(invites(db), where('email', '==', normalizeEmail(email)), where('status', '==', InviteStatus.Pending));

// The owner invites someone, or invites them again: a fresh pending invite replaces the old one,
// with the new role. ownerEmail is the owner's verified sign-in email; the invitee sees it as who the
// invite is from. Rejected while the person who accepted this invite is still a member.
export function inviteByEmail(
  owner: CalendarContext,
  ownerEmail: string,
  email: string,
  role: Role.Editor | Role.Viewer,
): Promise<void> {
  const invitee = normalizeEmail(email);
  return setDoc(doc(invites(owner.db), inviteId(owner.calendarId, invitee)), {
    calendarId: owner.calendarId,
    email: invitee,
    role,
    invitedBy: owner.uid,
    invitedByEmail: normalizeEmail(ownerEmail),
    status: InviteStatus.Pending,
    createdAt: serverTimestamp(),
  });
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

// Joins the invite's calendar with the invited role and marks the invite accepted, in one batch, so
// an invite works once. Needs a verified email: refresh the sign-in after the user verifies it, or
// Security Rules still see the old token. Once joined, the "my calendars" listener sees the calendar
// and, as the one joined last, it opens (ADR-0006).
export function acceptInvite(
  db: Firestore,
  me: { uid: string; name: string },
  invite: InviteEntry,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'calendars', invite.calendarId), {
    memberUids: arrayUnion(me.uid),
    [`members.${me.uid}`]: { role: invite.role, name: dropCutEmoji(me.name), joinedAt: serverTimestamp() },
  });
  batch.update(doc(invites(db), invite.id), { status: InviteStatus.Accepted, acceptedBy: me.uid });
  return batch.commit();
}
