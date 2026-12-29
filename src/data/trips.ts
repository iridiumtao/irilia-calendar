import { doc, setDoc, type FirestoreError, type Unsubscribe } from '@react-native-firebase/firestore';
import type { Trip } from '../model/mealPlan';
import { listCollection, stamp, type CalendarContext } from './context';
import { newItems } from './items';
import { editList, listenList, softDelete, type Listing } from './lists';
import { dropCutEmoji } from './text';

// Writes return a promise that settles when the server accepts or rejects them; see meals.ts.

export type StartTrip = {
  name?: string;
  date?: string | null; // 'YYYY-MM-DD', or null for no date yet
  ownerUid?: string; // defaults to the signed-in user
  items?: string[];
};

// The id is known at once, so the UI can open the new trip before the write is confirmed.
export function startTrip(ctx: CalendarContext, input: StartTrip = {}): { id: string; saved: Promise<void> } {
  const ref = doc(listCollection(ctx, 'trips'));
  const saved = setDoc(ref, {
    ownerUid: input.ownerUid ?? ctx.uid,
    name: dropCutEmoji(input.name ?? ''),
    date: input.date ?? null,
    items: newItems(ctx, 'trips', input.items),
    deletedAt: null,
    deletedBy: null,
    ...stamp(ctx),
  });
  return { id: ref.id, saved };
}

// Fields a trip edit may change. Items have their own functions in items.ts.
export type TripEdit = Partial<Omit<Trip, 'ownerUid' | 'items' | 'deletedAt' | 'deletedBy' | 'updatedBy' | 'updatedAt'>>;

export const editTrip = (ctx: CalendarContext, id: string, fields: TripEdit) => editList(ctx, 'trips', id, fields);

export const deleteTrip = (ctx: CalendarContext, id: string) => softDelete(ctx, 'trips', id);

export const listenTrips = (
  ctx: CalendarContext,
  onChange: (listing: Listing<Trip>) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe => listenList<Trip>(ctx, 'trips', onChange, onError);
