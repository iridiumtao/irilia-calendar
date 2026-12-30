import { useEffect, useState } from 'react';
import type { FirestoreError, Unsubscribe } from '@react-native-firebase/firestore';

import type { CalendarContext, Listing } from '../data';

type Listen<T> = (
  ctx: CalendarContext,
  onChange: (listing: Listing<T>) => void,
  onError: (error: FirestoreError) => void,
) => Unsubscribe;

const empty = {
  docs: [],
  unsyncedIds: [],
  serverConfirmed: false,
  upToDate: false,
  lastSyncedAt: null,
  downloaded: false,
};

// Keeps a listing from the data layer (listenMeals, listenTrips) in state.
export function useListing<T>(ctx: CalendarContext, listen: Listen<T>): Listing<T> {
  const [listing, setListing] = useState<Listing<T>>(empty);
  useEffect(
    () =>
      listen(ctx, setListing, (error) => {
        // Losing access is handled by the calendar gate; nothing useful to show here yet.
        console.warn('Listening failed', error);
      }),
    [ctx, listen],
  );
  return listing;
}
