import {
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type FirestoreError,
  type Unsubscribe,
} from '@react-native-firebase/firestore';
import type { Item } from '../model/mealPlan';
import { listCollection, stamp, type CalendarContext, type ListKind } from './context';
import { visibleItems } from './items';
import { cleanStrings } from './text';

// Shared by meals and trips: edit, soft delete and listen.

// Sends only the fields given, so two people editing different fields both keep their change.
export function editList(ctx: CalendarContext, kind: ListKind, id: string, fields: object): Promise<void> {
  return updateDoc(doc(listCollection(ctx, kind), id), { ...cleanStrings(fields), ...stamp(ctx) });
}

// The document stays; clients may not delete documents, and a late edit cannot bring it back
// (ADR-0003).
export function softDelete(ctx: CalendarContext, kind: ListKind, id: string): Promise<void> {
  return updateDoc(doc(listCollection(ctx, kind), id), {
    deletedAt: serverTimestamp(),
    deletedBy: ctx.uid,
    ...stamp(ctx),
  });
}

export type Listing<T> = {
  docs: Array<T & { id: string }>; // not deleted; items without text left out
  unsyncedIds: string[]; // documents with edits not yet confirmed by the server
  // False until this listener has had one snapshot from the server. Before that an empty list may
  // mean "not downloaded yet" rather than "nothing planned" (ADR-0001 S4.2). It also starts false
  // after an app restart while offline, even if the cache was downloaded earlier.
  serverConfirmed: boolean;
};

// Listens to the whole collection, not one month at a time (ADR-0004). onError means the listener
// has ended; subscribe again if access comes back.
export function listenList<T extends { items: Record<string, Item> }>(
  ctx: CalendarContext,
  kind: ListKind,
  onChange: (listing: Listing<T>) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  let serverConfirmed = false;
  const live = query(listCollection(ctx, kind), where('deletedAt', '==', null));
  return onSnapshot(
    live,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.fromCache) serverConfirmed = true;
      const docs = snapshot.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' }) as T;
        return { ...data, items: visibleItems(data.items), id: d.id };
      });
      const unsyncedIds = snapshot.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id);
      onChange({ docs, unsyncedIds, serverConfirmed });
    },
    onError,
  );
}
