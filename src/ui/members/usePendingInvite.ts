import { useEffect, useState } from 'react';

import { listenPendingInvite, type PendingInvite } from '../../data';
import { firestore } from '../../firebase';

// The owner's invite still waiting to be accepted, with its code, or null. Only listens while
// `listening` is true: only the owner may read the calendar's invites.
export function usePendingInvite(calendarId: string, listening: boolean): PendingInvite | null {
  const [pending, setPending] = useState<PendingInvite | null>(null);
  useEffect(() => {
    if (!listening) return;
    return listenPendingInvite(firestore, calendarId, setPending, (error) =>
      console.warn('Listening to invites failed', error),
    );
  }, [calendarId, listening]);
  return listening ? pending : null;
}
