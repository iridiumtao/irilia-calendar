import { useCallback, useEffect, useState } from 'react';

import { unseenRemoval, type RemovedCalendar, type RemovedCalendarsStore } from './removedCalendars';

// The calendars the signed-in user was removed from (ADR-0004 被移出之後), for the one-time notice and
// the read-only view. While useMyCalendar is in the 'removed' state, find its record here by
// calendarId and show it read-only. Pass removedCalendarsFor(db.app.name, uid) from src/data; get a new store when
// the account changes. It follows new removals as watchMyCalendar finds them.
//
// - notice: the removal to tell the user about now, or null. Call markSeen(notice.calendarId) once
//   they have seen it (e.g. when they close it), so it is never shown again on this phone.
// - removed: every calendar they were removed from, seen or not, oldest first; open one with
//   readRemovedCalendar(db, removed) to show what was downloaded, read-only.
export function useRemovedCalendars(store: RemovedCalendarsStore): {
  notice: RemovedCalendar | null;
  removed: RemovedCalendar[];
  markSeen: (calendarId: string) => void;
} {
  const [current, setCurrent] = useState({ store, removed: store.list() });

  useEffect(() => {
    setCurrent({ store, removed: store.list() });
    return store.subscribe((removed) => setCurrent({ store, removed }));
  }, [store]);

  const removed = current.store === store ? current.removed : store.list();
  const markSeen = useCallback((calendarId: string) => store.markSeen(calendarId), [store]);
  return { notice: unseenRemoval(removed), removed, markSeen };
}
