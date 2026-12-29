// TEMPORARY: stands in for useMyCalendar(calendarDeps, user) from src/calendar until the data
// team's branch is merged; it returns the same shape, so swapping it is a one-line change in
// App.tsx. The calendar must already exist in Firestore with you as a member: create
// calendars/<id> by hand with memberUids: [uid] and members: { [uid]: { role: 'owner' } }.
export type MyCalendarState =
  | { status: 'loading' }
  | { status: 'ready'; calendarId: string }
  | { status: 'error'; retry: () => void };

const TEST_CALENDAR_ID = process.env.EXPO_PUBLIC_TEST_CALENDAR_ID ?? 'test-cal';

export function useTestCalendar(): MyCalendarState {
  return { status: 'ready', calendarId: TEST_CALENDAR_ID };
}
