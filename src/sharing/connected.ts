// TEMPORARY PLACEHOLDER WIRING (src/sharing): delete with the rest of this folder. See README.md.
//
// Connects the placeholder screens to Firebase. The real UI may reuse these hooks as they are or
// move them; the logic underneath (src/data/invites.ts, refreshEmailVerified) is what must stay.

import { useEffect, useState } from 'react';

import { refreshEmailVerified } from '../auth/firebaseAuthService';
import { DEFAULT_MEMBER_NAME, EmailNotVerifiedError } from '../calendar/myCalendar';
import { acceptInvite, cancelInvite, inviteByEmail, listenCalendarInvites, listenMyInvites } from '../data/invites';
import { firestore } from '../firebase';
import type { InviteEntry, Role } from '../model/mealPlan';

type Me = { uid: string; email: string | null; displayName: string | null };

// Pending invites to my email, for people who already have a calendar. Errors leave the list empty:
// the prompt is optional, so the placeholder only logs them.
export function useMyPendingInvites(email: string | null): InviteEntry[] {
  const [invites, setInvites] = useState<InviteEntry[]>([]);
  useEffect(() => {
    if (!email) return;
    return listenMyInvites(
      firestore,
      email,
      (state) => setInvites(state.invites),
      (error) => console.warn('Listening to my invites failed', error),
    );
  }, [email]);
  return invites;
}

// The owner's list of this calendar's invites; null until the first snapshot.
export function useCalendarInvites(calendarId: string): InviteEntry[] | null {
  const [invites, setInvites] = useState<InviteEntry[] | null>(null);
  useEffect(
    () =>
      listenCalendarInvites(
        firestore,
        calendarId,
        setInvites,
        (error) => console.warn('Listening to calendar invites failed', error),
      ),
    [calendarId],
  );
  return invites;
}

// Accepting and inviting both need a verified email on a fresh sign-in token (Security Rules).
async function requireVerifiedEmail() {
  if (!(await refreshEmailVerified())) throw new EmailNotVerifiedError();
}

export async function acceptInviteNow(me: Me, invite: InviteEntry): Promise<void> {
  await requireVerifiedEmail();
  await acceptInvite(firestore, { uid: me.uid, name: me.displayName || DEFAULT_MEMBER_NAME }, invite);
}

export async function inviteNow(
  me: Me,
  calendarId: string,
  email: string,
  role: Role.Editor | Role.Viewer,
): Promise<void> {
  await requireVerifiedEmail();
  if (!me.email) throw new EmailNotVerifiedError();
  await inviteByEmail({ db: firestore, calendarId, uid: me.uid }, me.email, email, role);
}

export const cancelInviteNow = (calendarId: string, email: string) => cancelInvite(firestore, calendarId, email);
