import { useMemo, useRef } from 'react';

import { refreshEmailVerified } from '../../auth/firebaseAuthService';
import type { AuthUser } from '../../auth/useAuthUser';
import { calendarSwitches } from '../../calendar/switchTracker';
import { useInvitesForMe, type InvitesForMeDeps } from '../../calendar/useInvitesForMe';
import { listenMyInvites, switchToInvitedCalendar, type CurrentCalendar } from '../../data';
import { firestore } from '../../firebase';

// Invites that arrive while the user already has a calendar (#17 case C, #20), and switching to one.
// `current` is read when the switch starts, so the listener isn't restarted on every calendar change.
export function useSwitchInvites(user: AuthUser, current: CurrentCalendar & { myName: string }) {
  const now = useRef(current);
  now.current = current;
  const deps = useMemo<InvitesForMeDeps>(
    () => ({
      listen: (email, onChange, onError) => listenMyInvites(firestore, email, onChange, onError),
      ensureVerifiedEmail: refreshEmailVerified,
      switchTo: (invite) => {
        const { myName, ...calendar } = now.current;
        // Tracked, so the calendar gate keeps this calendar open until the server answers.
        return calendarSwitches.track(
          switchToInvitedCalendar(firestore, { uid: user.uid, name: myName }, invite, calendar),
        );
      },
    }),
    [user.uid],
  );
  return useInvitesForMe(deps, user.email, current.calendarId);
}
