import { doc, onSnapshot, setDoc, type FirestoreError, type Unsubscribe } from '@react-native-firebase/firestore';
import type { HexColor, ListColor, MealIcon, MealType } from '../model/mealPlan';
import { stamp, type CalendarContext } from './context';
import { DEFAULT_LOOK, iconChange, isHexColor, readLook, TYPE_NAME_MAX, type Look } from './lookValues';

export * from './lookValues';

// The shared look (ADR-0004 外觀設定): each meal type's icon and color, and the four list tints.
// One document per calendar, calendars/{cid}/settings/look; whoever changes it changes it for every
// member. Theme colors (background, members' colors) are per phone: see themeColors.ts.
//
// Writes merge field by field, so two members changing different types both keep their change; the
// same field: the later write wins (ADR-0003). Like other writes they settle when the server answers,
// so .catch() them rather than await them. Use can(role, 'editLook') to offer changes: viewers'
// writes are rejected.

const lookRef = (ctx: CalendarContext) => doc(ctx.db, 'calendars', ctx.calendarId, 'settings', 'look');

// merge: true writes only the given leaf fields, and also creates the document the first time.
const writeLook = (ctx: CalendarContext, fields: object) =>
  setDoc(lookRef(ctx), { ...fields, ...stamp(ctx) }, { merge: true });

const notAColor = (value: string) => Promise.reject(new Error(`Not a #RRGGBB color: ${value}`));

// Pass the look currently shown, so a swap takes the icon the other type has now.
export function setTypeIcon(ctx: CalendarContext, look: Look, type: MealType, icon: MealIcon): Promise<void> {
  const types = iconChange(look, type, icon);
  return Object.keys(types).length ? writeLook(ctx, { types }) : Promise.resolve();
}

export function setTypeColor(ctx: CalendarContext, type: MealType, color: HexColor): Promise<void> {
  if (!isHexColor(color)) return notAColor(color);
  return writeLook(ctx, { types: { [type]: { color: color.toUpperCase() } } });
}

// Renames a meal type for everyone in the calendar; an empty name goes back to the default.
export function setTypeName(ctx: CalendarContext, type: MealType, name: string): Promise<void> {
  return writeLook(ctx, { types: { [type]: { name: name.trim().slice(0, TYPE_NAME_MAX) } } });
}

export function setListColor(ctx: CalendarContext, listColor: ListColor, color: HexColor): Promise<void> {
  if (!isHexColor(color)) return notAColor(color);
  return writeLook(ctx, { listColors: { [listColor]: color.toUpperCase() } });
}

// Writes the complete shared look in one operation, including any custom names.
export function replaceLook(ctx: CalendarContext, look: Look): Promise<void> {
  return setDoc(lookRef(ctx), { ...look, ...stamp(ctx) });
}

// 「恢復原本樣子」 for the shared part: writes every default back. The theme colors on this phone are
// cleared separately (themeColorsFile(...).clear()). Undo stays on screen only (ADR-0004).
export function resetLook(ctx: CalendarContext): Promise<void> {
  return replaceLook(ctx, DEFAULT_LOOK);
}

export type LookListing = {
  look: Look;
  fromServer: boolean; // false while it comes from the local cache only
};

// Reports the look right away from the cache (the defaults when nothing is cached), then each
// change. onError means the listener has ended, e.g. after the user was removed.
export function listenLook(
  ctx: CalendarContext,
  onChange: (listing: LookListing) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  return onSnapshot(
    lookRef(ctx),
    { includeMetadataChanges: true },
    (snapshot) => onChange({ look: readLook(snapshot.data()), fromServer: !snapshot.metadata.fromCache }),
    onError,
  );
}
