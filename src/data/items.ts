import { deleteField, doc, Timestamp, updateDoc } from '@react-native-firebase/firestore';
import type { Item } from '../model/mealPlan';
import { listCollection, stamp, type CalendarContext, type ListKind } from './context';
import { dropCutEmoji } from './text';

// A meal or a shopping trip, the two documents that hold a list of items.
export type ListRef = { kind: ListKind; id: string };

// Each item is written on its own path, so two people editing different items both keep their
// change (ADR-0003). Item ids come from Firestore's auto-id generator, which works offline.
const newItemId = (ctx: CalendarContext, kind: ListKind) => doc(listCollection(ctx, kind)).id;
const newItem = (text: string): Item => ({ text: dropCutEmoji(text), done: false, addedAt: Timestamp.now() });

export function newItems(ctx: CalendarContext, kind: ListKind, texts: string[] = []): Record<string, Item> {
  return Object.fromEntries(texts.map((text) => [newItemId(ctx, kind), newItem(text)]));
}

// The returned promise settles when the server accepts or rejects the write; offline it stays
// pending, so the UI should not wait on it (see the Firestore skill).
export function addItem(ctx: CalendarContext, list: ListRef, text: string): { id: string; saved: Promise<void> } {
  const id = newItemId(ctx, list.kind);
  const saved = updateDoc(doc(listCollection(ctx, list.kind), list.id), {
    [`items.${id}`]: newItem(text),
    ...stamp(ctx),
  });
  return { id, saved };
}

export function setItemDone(ctx: CalendarContext, list: ListRef, itemId: string, done: boolean): Promise<void> {
  return updateDoc(doc(listCollection(ctx, list.kind), list.id), {
    [`items.${itemId}.done`]: done,
    ...stamp(ctx),
  });
}

// If someone checks the item after it was removed, only `done` comes back; such items have no
// text and are hidden (ADR-0003).
export function removeItem(ctx: CalendarContext, list: ListRef, itemId: string): Promise<void> {
  return updateDoc(doc(listCollection(ctx, list.kind), list.id), {
    [`items.${itemId}`]: deleteField(),
    ...stamp(ctx),
  });
}

export function visibleItems(items: Record<string, Partial<Item>> = {}): Record<string, Item> {
  return Object.fromEntries(
    Object.entries(items).filter(([, item]) => typeof item?.text === 'string'),
  ) as Record<string, Item>;
}
