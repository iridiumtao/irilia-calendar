import { doc, setDoc, type FirestoreError, type Unsubscribe } from '@react-native-firebase/firestore';
import { MealColor, type Meal, type MealType } from '../model/mealPlan';
import { listCollection, stamp, type CalendarContext } from './context';
import { newItems } from './items';
import { editList, listenList, softDelete, type Listing } from './lists';
import { dropCutEmoji } from './text';

// Writes return a promise that settles when the server accepts or rejects them. Offline it stays
// pending, so the UI should not wait on it; .catch() it to tell the user when a change was not saved.

// One meal per person per day, guaranteed by the document id (ADR-0004).
export const mealId = (date: string, ownerUid: string) => `${date}_${ownerUid}`;

export type PlanMeal = {
  date: string; // 'YYYY-MM-DD'
  type: MealType;
  // Whose meal it is: the signed-in user by default, or another current member when an owner or
  // editor plans it for them (Security Rules reject anyone else). It stays theirs, whoever plans it.
  ownerUid?: string;
  backgroundColor?: MealColor; // defaults to Color1
  name?: string;
  items?: string[];
};

// Writes the whole document, so planning a deleted day starts over and old items do not come back.
// If two phones plan the same person's day offline, the one that arrives last wins (ADR-0003).
// That includes planning a day someone else already planned: their meal is replaced, so offer
// planning only on an empty seat and edit an existing meal instead.
export function planMeal(ctx: CalendarContext, input: PlanMeal): Promise<void> {
  const ownerUid = input.ownerUid ?? ctx.uid;
  return setDoc(doc(listCollection(ctx, 'meals'), mealId(input.date, ownerUid)), {
    date: input.date,
    ownerUid,
    type: input.type,
    backgroundColor: input.backgroundColor ?? MealColor.Color1,
    name: dropCutEmoji(input.name ?? ''),
    items: newItems(ctx, 'meals', input.items),
    deletedAt: null,
    deletedBy: null,
    ...stamp(ctx),
  });
}

// Fields a meal edit may change. Items have their own functions in items.ts.
export type MealEdit = Partial<
  Omit<Meal, 'date' | 'ownerUid' | 'items' | 'deletedAt' | 'deletedBy' | 'updatedBy' | 'updatedAt'>
>;

export const editMeal = (ctx: CalendarContext, id: string, fields: MealEdit) => editList(ctx, 'meals', id, fields);

export const deleteMeal = (ctx: CalendarContext, id: string) => softDelete(ctx, 'meals', id);

export const listenMeals = (
  ctx: CalendarContext,
  onChange: (listing: Listing<Meal>) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe => listenList<Meal>(ctx, 'meals', onChange, onError);
