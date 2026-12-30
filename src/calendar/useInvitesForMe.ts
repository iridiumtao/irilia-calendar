import { useCallback, useEffect, useState } from 'react';

import type { InviteEntry } from '../model/mealPlan';
import { EmailNotVerifiedError } from './myCalendar';

// Pending invites to the signed-in user's email while they are already in a calendar (ADR-0006
// 邀請與加入). watchMyCalendar only looks for invites when the user has no calendar; this covers
// everyone else, e.g. two people who each signed up before one invited the other.
//
// accept joins the invited calendar and gives up the current one (switchToInvitedCalendar in
// src/data/switchCalendar.ts). It rejects with EmailNotVerifiedError until the email is verified
// (an invite found by its code needs no verified email),
// with OwnCalendarSharedError when the user's own calendar has other members, or with the server's
// error, e.g. the invite was cancelled meanwhile. Once the server confirms, watchMyCalendar opens the
// new calendar, as the one joined last. Ask before calling it: the current calendar is given up and
// nothing is merged.

export type InvitesForMeDeps = {
  listen: (
    email: string,
    onChange: (state: { invites: InviteEntry[]; fromServer: boolean }) => void,
    onError: (error: unknown) => void,
  ) => () => void;
  ensureVerifiedEmail: () => Promise<boolean>; // refreshEmailVerified
  switchTo: (invite: InviteEntry) => Promise<void>;
};

export function useInvitesForMe(
  deps: InvitesForMeDeps,
  email: string | null,
  calendarId: string,
): { invites: InviteEntry[]; accept: (invite: InviteEntry) => Promise<void> } {
  const [invites, setInvites] = useState<InviteEntry[]>([]);

  useEffect(() => {
    if (!email) return;
    return deps.listen(
      email,
      // Never an invite to the calendar the user is already in.
      (state) => setInvites(state.invites.filter((invite) => invite.calendarId !== calendarId)),
      (error) => console.warn('Listening to my invites failed', error),
    );
  }, [deps, email, calendarId]);

  const accept = useCallback(
    async (invite: InviteEntry) => {
      if (!invite.code && !(await deps.ensureVerifiedEmail())) throw new EmailNotVerifiedError();
      await deps.switchTo(invite);
    },
    [deps],
  );

  return { invites: email ? invites : [], accept };
}
