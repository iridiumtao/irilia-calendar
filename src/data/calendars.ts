import { calendarSwitches } from '../calendar/switchTracker';
import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type DocumentSnapshot,
  type Unsubscribe,
} from '@react-native-firebase/firestore';
import { readCalendar, type ListenCalendar } from '../calendar/calendarInfo';
import type { CalendarEntry, CalendarsSnapshot, MyCalendarDeps } from '../calendar/myCalendar';
import { Role, type Calendar } from '../model/mealPlan';
import { acceptInvite, findMyInvitesOnServer } from './invites';
import { recordGoneCalendar, removedCalendarsFor, removedMembersOf } from './removedCalendars';
import { dropCutEmoji } from './text';

// Firestore side of finding and creating the user's calendar (ADR-0004); the logic around it is
// in src/calendar/myCalendar.ts.

const myCalendars = (db: Firestore, uid: string) =>
  query(collection(db, 'calendars'), where('memberUids', 'array-contains', uid));

const toEntry = (uid: string) => (snapshot: DocumentSnapshot): CalendarEntry => {
  const data = snapshot.data({ serverTimestamps: 'estimate' }) as Partial<Calendar>;
  return {
    id: snapshot.id,
    joinedAt: data.members?.[uid]?.joinedAt?.toMillis() ?? null,
    pendingWrite: snapshot.metadata.hasPendingWrites,
    closed: data.closedAt != null,
  };
};

// Includes metadata changes, so the listener hears when the server confirms a new calendar.
// onDocs, if given, gets each snapshot's calendar documents first.
export function listenMyCalendars(
  db: Firestore,
  uid: string,
  onChange: (snapshot: CalendarsSnapshot) => void,
  onError: (error: unknown) => void,
  onDocs?: (docs: DocumentSnapshot[]) => void,
): Unsubscribe {
  return onSnapshot(
    myCalendars(db, uid),
    { includeMetadataChanges: true },
    (snapshot) => {
      onDocs?.(snapshot.docs);
      onChange({ calendars: snapshot.docs.map(toEntry(uid)), fromServer: !snapshot.metadata.fromCache });
    },
    onError,
  );
}

// Asks the server for the user's own calendar, after their create was rejected. Reads the document,
// not the listener's query: a query get while that query is being listened to can be answered from
// the listener's current view without a server round trip. A missing calendar is denied by the read
// rule, so this throws rather than returning an empty list.
export async function findMyCalendarsOnServer(db: Firestore, uid: string): Promise<CalendarEntry[]> {
  const snapshot = await getDocFromServer(doc(db, 'calendars', uid));
  return snapshot.exists() ? [toEntry(uid)(snapshot)] : [];
}

// The calendar a user creates for themselves has their uid as its id, so two phones creating it
// at once write the same document and Security Rules reject the second (ADR-0004).
export function createMyCalendar(db: Firestore, uid: string, name: string): Promise<void> {
  return setDoc(doc(db, 'calendars', uid), {
    ownerUid: uid,
    memberUids: [uid],
    members: { [uid]: { role: Role.Owner, name: dropCutEmoji(name), joinedAt: serverTimestamp() } },
  });
}

// The owner opens their own closed calendar again (ADR-0004 關閉自己的行事曆). Security Rules allow it
// only while they are its only member. Its meals and trips are as they left them.
export function reopenMyCalendar(db: Firestore, uid: string): Promise<void> {
  return updateDoc(doc(db, 'calendars', uid), { closedAt: null });
}

// Keeps the record of removed calendars in step with the list (ADR-0004 被移出之後). It notes each
// calendar's members, so a removal recorded later can still name the seats. The server's list
// clears removals undone by joining again. A calendar the user is known to be removed from is left
// out of cache-only lists: the cache still holds it as it was before the removal, so it would open
// as if nothing happened, e.g. offline after the removal, and edits made there would be rejected
// later. Its downloaded content stays readable through readRemovedCalendar.
export function listenMyCalendarsKeepingRemovals(
  db: Firestore,
  uid: string,
  onChange: (snapshot: CalendarsSnapshot) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const removed = removedCalendarsFor(db.app.name, uid);
  return listenMyCalendars(
    db,
    uid,
    (snapshot) => {
      if (snapshot.fromServer) {
        removed.stillMember(snapshot.calendars.map((c) => c.id));
        onChange(snapshot);
      } else {
        onChange({ ...snapshot, calendars: snapshot.calendars.filter((c) => !removed.isRemoved(c.id)) });
      }
    },
    onError,
    (docs) =>
      docs.forEach((d) => removed.noteMembers(d.id, removedMembersOf(d.data({ serverTimestamps: 'estimate' }), uid))),
  );
}

// ensureVerifiedEmail comes from the auth side (refreshEmailVerified in src/auth/firebaseAuthService.ts).
export const firestoreCalendarDeps = (
  db: Firestore,
  ensureVerifiedEmail: () => Promise<boolean>,
): MyCalendarDeps => ({
  listen: (uid, onChange, onError) => listenMyCalendarsKeepingRemovals(db, uid, onChange, onError),
  create: (uid, name) => createMyCalendar(db, uid, name),
  findOnServer: (uid) => findMyCalendarsOnServer(db, uid),
  findInvites: (email) => findMyInvitesOnServer(db, email),
  accept: (uid, name, invite) => acceptInvite(db, { uid, name }, invite),
  ensureVerifiedEmail,
  reopen: (uid) => reopenMyCalendar(db, uid),
  gone: (uid, calendarId) => recordGoneCalendar(db, uid, calendarId),
  rememberedOpen: (uid) => removedCalendarsFor(db.app.name, uid).rememberedOpen(),
  rememberOpen: (uid, calendarId) => removedCalendarsFor(db.app.name, uid).rememberOpen(calendarId),
  frozenOn: (uid) => removedCalendarsFor(db.app.name, uid).frozenOn(),
  moveOn: (uid, calendarId) => removedCalendarsFor(db.app.name, uid).moveOn(calendarId),
  switches: calendarSwitches,
});

// Members and the signed-in user's role in one calendar (ADR-0004), following role changes. Someone
// who is not a member cannot read the calendar, so the listener ends with an error rather than
// reporting an empty calendar; that is also what a removed member gets once the server knows.
export function listenCalendar(
  db: Firestore,
  calendarId: string,
  uid: string,
  onChange: Parameters<ListenCalendar>[2],
  onError: (error: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'calendars', calendarId),
    // Includes metadata changes, so a cached calendar later confirmed by the server with the same
    // data still reports fromServer.
    { includeMetadataChanges: true },
    (snapshot) => {
      const fromServer = !snapshot.metadata.fromCache;
      // Not in the cache yet: wait for the server, whose answer is the document or an error.
      if (!snapshot.exists()) return;
      onChange({ ...readCalendar(snapshot.data({ serverTimestamps: 'estimate' }), uid), fromServer });
    },
    onError,
  );
}

// For useCalendar; create once, outside render.
export const firestoreListenCalendar =
  (db: Firestore): ListenCalendar =>
  (calendarId, uid, onChange, onError) =>
    listenCalendar(db, calendarId, uid, onChange, onError);
