import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDocsFromServer,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
} from '@react-native-firebase/firestore';
import { InviteStatus, Role, type InviteEntry } from '../model/mealPlan';
import { removedCalendarsFor } from './removedCalendars';
import { dropCutEmoji } from './text';

// Accepting an invite while already in a calendar (ADR-0004 邀請與加入, 關閉自己的行事曆). One
// calendar per user: the user joins the invited calendar and gives up the one they are in, in one
// batch. Calendars are never merged; what was planned in the old one stays there.
//
// - Their own calendar, with nobody else in it: closed (closedAt). Its pending invites are cancelled
//   in the same batch, so nobody joins a calendar its owner gave up (e.g. when both invited each
//   other). If they later leave the new calendar and have no other, watchMyCalendar opens it again.
//   Security Rules refuse closing it twice, so a second phone that still shows it cannot switch too.
// - Their own calendar with other members: refused (OwnCalendarSharedError). The owner cannot leave
//   or hand it over (ADR-0004), and closing it would shut the others out.
// - Someone else's calendar, as an editor or a viewer: they leave it.
//
// Needs a connection: it asks the server for the pending invites to cancel, and Security Rules
// check the invite and the verified email. Refresh the sign-in first (refreshEmailVerified).

export class OwnCalendarSharedError extends Error {
  constructor() {
    super('Your calendar has other members, so you cannot switch to another calendar');
    this.name = 'OwnCalendarSharedError';
  }
}

// The calendar the user is in now, as listenCalendar reports it.
export type CurrentCalendar = { calendarId: string; myRole: Role | null; memberCount: number };

const pendingInvitesOf = (db: Firestore, calendarId: string) =>
  getDocsFromServer(
    query(collection(db, 'invites'), where('calendarId', '==', calendarId), where('status', '==', InviteStatus.Pending)),
  );

export async function switchToInvitedCalendar(
  db: Firestore,
  me: { uid: string; name: string },
  invite: InviteEntry,
  current: CurrentCalendar,
): Promise<void> {
  if (current.calendarId === invite.calendarId) throw new Error('Already in this calendar');
  const owner = current.myRole === Role.Owner;
  if (owner && current.memberCount > 1) throw new OwnCalendarSharedError();

  const pending = owner ? await pendingInvitesOf(db, current.calendarId) : null;

  const batch = writeBatch(db);
  batch.update(doc(db, 'calendars', invite.calendarId), {
    memberUids: arrayUnion(me.uid),
    [`members.${me.uid}`]: { role: invite.role, name: dropCutEmoji(me.name), joinedAt: serverTimestamp() },
  });
  batch.update(doc(db, 'invites', invite.id), { status: InviteStatus.Accepted, acceptedBy: me.uid });

  const currentRef = doc(db, 'calendars', current.calendarId);
  if (owner) {
    batch.update(currentRef, { closedAt: serverTimestamp() });
    pending?.docs.forEach((d) => batch.update(d.ref, { status: InviteStatus.Cancelled }));
  } else {
    batch.update(currentRef, { memberUids: arrayRemove(me.uid), [`members.${me.uid}`]: deleteField() });
    // Leaving on this phone, so it is not told as a removal (src/calendar/removedCalendars.ts).
    removedCalendarsFor(db.app.name, me.uid).noteLeaving(current.calendarId);
  }
  try {
    await batch.commit();
  } catch (error) {
    if (!owner) removedCalendarsFor(db.app.name, me.uid).takeLeaving(current.calendarId);
    throw error;
  }

  // Another phone of the same account may have invited someone between the lookup and the commit.
  // Once closed, Security Rules refuse new invites, so one more sweep catches every leftover. If it
  // fails (e.g. offline), a leftover invite still cannot be accepted: closed calendars can't be joined.
  if (owner) {
    try {
      const late = await pendingInvitesOf(db, current.calendarId);
      if (!late.empty) {
        const sweep = writeBatch(db);
        late.docs.forEach((d) => sweep.update(d.ref, { status: InviteStatus.Cancelled }));
        await sweep.commit();
      }
    } catch (error) {
      console.warn('Cancelling invites of the closed calendar failed', error);
    }
  }
}
