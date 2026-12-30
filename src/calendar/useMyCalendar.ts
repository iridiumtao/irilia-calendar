import { useEffect, useRef, useState } from 'react';

import { DEFAULT_MEMBER_NAME, watchMyCalendar, type CalendarState, type MyCalendarDeps } from './myCalendar';

const LOADING: CalendarState = { status: 'loading' };

// The signed-in user's calendar. The email is read when the account changes, to look for invites.
// Restarts only when the account changes; a state from a previous
// account is never returned. Pass deps that keep the same identity across renders.
export function useMyCalendar(
  deps: MyCalendarDeps,
  user: { uid: string; displayName: string | null; email?: string | null },
): CalendarState {
  const name = useRef(user.displayName);
  useEffect(() => {
    name.current = user.displayName;
  }, [user.displayName]);

  const [current, setCurrent] = useState<{ uid: string; state: CalendarState }>({
    uid: user.uid,
    state: LOADING,
  });

  useEffect(
    () =>
      watchMyCalendar(
        deps,
        { uid: user.uid, email: user.email ?? null },
        () => name.current || DEFAULT_MEMBER_NAME,
        (state) => setCurrent({ uid: user.uid, state }),
      ),
    [deps, user.uid],
  );

  return current.uid === user.uid ? current.state : LOADING;
}
