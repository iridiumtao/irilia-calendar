import { doc, onSnapshot, type Firestore } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

// TEMPORARY: reads calendars/{id} directly until the data team exposes members (ADR-0004
// Calendar.members). Replace with their API and delete this file.

export type Role = 'owner' | 'editor' | 'viewer';
export type Member = { uid: string; name: string; role: Role; joinedAt: number };

type StoredMember = { role?: Role; name?: string; joinedAt?: { toMillis(): number } };

export function useCalendarMembers(db: Firestore, calendarId: string): Member[] | null {
  const [members, setMembers] = useState<Member[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'calendars', calendarId),
        (snap) => {
          const stored = (snap.data()?.members ?? {}) as Record<string, StoredMember>;
          setMembers(
            Object.entries(stored)
              .map(([uid, m]) => ({
                uid,
                name: m.name ?? '',
                role: m.role ?? 'viewer',
                joinedAt: m.joinedAt?.toMillis() ?? 0,
              }))
              // Member colors follow joinedAt (ADR-0004).
              .sort((a, b) => a.joinedAt - b.joinedAt),
          );
        },
        (error) => console.warn('Listening to members failed', error),
      ),
    [db, calendarId],
  );
  return members;
}
