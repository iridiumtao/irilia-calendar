import {
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  type FirestoreError,
  type Unsubscribe,
} from '@react-native-firebase/firestore';
import type { Item } from '../model/mealPlan';
import { listCollection, stamp, type CalendarContext, type ListKind } from './context';
import { downloadedFlag } from './downloaded';
import { visibleItems } from './items';
import { cleanStrings } from './text';

// Shared by meals and trips: edit, soft delete and listen.

// Fields an edit never writes, whatever the caller passes: deletion and items have their own
// functions, the stamp is added here, and a meal's date and owner are fixed by its id. Without
// this, saving a draft copied from an old snapshot would bring back a deleted document or drop
// items someone else added (ADR-0003). New fields stay editable without changing this list.
const notEditable: Record<ListKind, string[]> = {
  meals: ['id', 'items', 'deletedAt', 'deletedBy', 'updatedBy', 'updatedAt', 'ownerUid', 'date'],
  trips: ['id', 'items', 'deletedAt', 'deletedBy', 'updatedBy', 'updatedAt', 'ownerUid'],
};

// Sends only the editable fields given, so two people editing different fields both keep their
// change. Undefined values are skipped; null is written (a trip's date: null clears its date).
export function editList(ctx: CalendarContext, kind: ListKind, id: string, fields: object): Promise<void> {
  const editable = Object.fromEntries(
    Object.entries(fields).filter(
      ([key, value]) => value !== undefined && !notEditable[kind].includes(key.split('.')[0]),
    ),
  );
  return updateDoc(doc(listCollection(ctx, kind), id), { ...cleanStrings(editable), ...stamp(ctx) });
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
  // Documents with writes not yet confirmed by the server, including ones deleted on this phone
  // and therefore no longer in docs.
  unsyncedIds: string[];
  // False until this listener has had one snapshot from the server. It starts false again after
  // every app restart, even when the list was downloaded before; use it for "up to date now".
  serverConfirmed: boolean;
  // True once this list has had any server snapshot on this phone for this user, kept across app
  // restarts and cleared on sign-out. While false, an empty day means "not downloaded yet"; once
  // true, it means "nothing planned" (ADR-0001 S4.2), even offline.
  downloaded: boolean;
};

// Listens to the whole collection, deleted documents included, not one month at a time
// (ADR-0004). Deleted ones are filtered here rather than in the query, so a delete still waiting
// to sync stays visible in unsyncedIds. onError means the listener has ended; subscribe again if
// access comes back.
export function listenList<T extends { items: Record<string, Item> }>(
  ctx: CalendarContext,
  kind: ListKind,
  onChange: (listing: Listing<T>) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  let serverConfirmed = false;
  const flag = downloadedFlag({ uid: ctx.uid, calendarId: ctx.calendarId, kind });
  let downloaded = readFlag(flag);
  return onSnapshot(
    listCollection(ctx, kind),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        serverConfirmed = true;
        if (!downloaded) {
          downloaded = true;
          saveFlag(flag);
        }
      }
      const docs = snapshot.docs
        .map((d) => ({ data: d.data({ serverTimestamps: 'estimate' }) as T & { deletedAt: unknown }, id: d.id }))
        .filter(({ data }) => data.deletedAt == null)
        .map(({ data, id }) => ({ ...data, items: visibleItems(data.items), id }));
      const unsyncedIds = snapshot.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id);
      onChange({ docs, unsyncedIds, serverConfirmed, downloaded });
    },
    onError,
  );
}

// A disk error only costs the remembered state: this run still knows, and the next run shows
// "not downloaded yet" until it is online again.
function readFlag(flag: ReturnType<typeof downloadedFlag>): boolean {
  try {
    return flag.get();
  } catch (error) {
    console.warn('Reading the downloaded flag failed', error);
    return false;
  }
}

function saveFlag(flag: ReturnType<typeof downloadedFlag>): void {
  try {
    flag.set();
  } catch (error) {
    console.warn('Saving the downloaded flag failed', error);
  }
}
