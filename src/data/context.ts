import { collection, serverTimestamp, type Firestore } from '@react-native-firebase/firestore';

// Who is writing, and to which calendar. The caller passes the signed-in user's uid and the id
// of the calendar they belong to (ADR-0004).
export type CalendarContext = {
  db: Firestore;
  calendarId: string;
  uid: string;
};

export type ListKind = 'meals' | 'trips';

export const listCollection = (ctx: CalendarContext, kind: ListKind) =>
  collection(ctx.db, 'calendars', ctx.calendarId, kind);

// Every write carries who made it and the server time (ADR-0003); Security Rules check both.
export const stamp = (ctx: CalendarContext) => ({
  updatedBy: ctx.uid,
  updatedAt: serverTimestamp(),
});
