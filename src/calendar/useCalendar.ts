import { useEffect, useState } from 'react';

import type { CalendarListing, ListenCalendar } from './calendarInfo';

export type CalendarView =
  | { status: 'loading' }
  | { status: 'ready'; calendar: CalendarListing }
  // The calendar can no longer be read, e.g. the user was removed from it. Don't explain it here:
  // useRemovedCalendars gives the one-time notice once the server confirms the removal (ADR-0004).
  | { status: 'error'; error: unknown };

const LOADING: CalendarView = { status: 'loading' };

// Members and the signed-in user's role in the open calendar, following role changes as they
// arrive. Offline it shows the role last downloaded (calendar.fromServer is false), which can be
// out of date, e.g. right after being made a viewer; a change made meanwhile is then rejected and
// handled as in ADR-0003. A listener that ends with an error is not restarted here. Use can(calendar.myRole, action) from permissions.ts to decide what to offer. Restarts
// when the calendar or user changes; a view of the previous one is never returned. Pass a listen
// function that keeps the same identity across renders.
export function useCalendar(listen: ListenCalendar, calendarId: string, uid: string): CalendarView {
  const key = `${calendarId}/${uid}`;
  const [current, setCurrent] = useState<{ key: string; view: CalendarView }>({ key, view: LOADING });

  useEffect(() => {
    let active = true;
    const stop = listen(
      calendarId,
      uid,
      (calendar) => active && setCurrent({ key, view: { status: 'ready', calendar } }),
      (error) => active && setCurrent({ key, view: { status: 'error', error } }),
    );
    return () => {
      active = false;
      stop();
      // Forget this subscription's view, so switching back to this calendar (A -> B -> A) shows
      // loading until the new listener answers, never the role from before.
      setCurrent((c) => (c.key === key ? { key, view: LOADING } : c));
    };
  }, [listen, calendarId, uid, key]);

  return current.key === key ? current.view : LOADING;
}
