import { useEffect, useRef, useState } from 'react';

import { DEFAULT_MEMBER_NAME, watchMyCalendar, type CalendarState, type MyCalendarDeps } from './myCalendar';

const LOADING: CalendarState = { status: 'loading' };

// The signed-in user's calendar. Restarts only when the account changes, not when its name or email
// does; a state from a previous account is never returned. Pass deps that keep the same identity across renders.
export function useMyCalendar(
  deps: MyCalendarDeps,
  user: { uid: string; displayName: string | null; email?: string | null },
): CalendarState {
  const latest = useRef(user);
  useEffect(() => {
    latest.current = user;
  }, [user]);

  const [current, setCurrent] = useState<{ uid: string; state: CalendarState }>({
    uid: user.uid,
    state: LOADING,
  });

  useEffect(
    () =>
      watchMyCalendar(
        deps,
        {
          uid: user.uid,
          get email() {
            return latest.current.email ?? null;
          },
        },
        () => latest.current.displayName || DEFAULT_MEMBER_NAME,
        (state) => setCurrent({ uid: user.uid, state }),
      ),
    [deps, user.uid],
  );

  return current.uid === user.uid ? current.state : LOADING;
}
