import { useEffect, useState } from 'react';

import { listenCalendarInvites } from '../../data';
import { firestore } from '../../firebase';
import { InviteStatus } from '../../model/mealPlan';

// The owner's invite still waiting to be accepted, as its email, or null. Only listens while
// `listening` is true: only the owner may read the calendar's invites.
export function usePendingInvite(calendarId: string, listening: boolean): string | null {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    if (!listening) return;
    return listenCalendarInvites(
      firestore,
      calendarId,
      (invites) => {
        const pending = invites
          .filter((invite) => invite.status === InviteStatus.Pending)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setEmail(pending[0]?.email ?? null);
      },
      (error) => console.warn('Listening to invites failed', error),
    );
  }, [calendarId, listening]);
  return listening ? email : null;
}
