import type { AuthUser } from '../auth/useAuthUser';
import { MealType, type Item, type Meal } from '../model/mealPlan';
import { t, type TextKey } from './i18n';
import { colors } from './theme';
import type { Member } from './useCalendarMembers';

// The front end is designed for two people (ADR-0001): you and the first other member.

export type Person = { uid: string; name: string; initial: string; dot: string; dotInk: string };

export type People = { me: Person; partner: Person | null; canEdit: boolean };

const initialOf = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? '?';

export function buildPeople(members: Member[] | null, user: AuthUser): People {
  const mine = members?.find((m) => m.uid === user.uid);
  const other = members?.find((m) => m.uid !== user.uid);
  const myName = mine?.name || user.displayName || user.email || '';
  return {
    me: { uid: user.uid, name: myName, initial: initialOf(myName), dot: colors.me, dotInk: colors.onDark },
    partner: other
      ? { uid: other.uid, name: other.name, initial: initialOf(other.name), dot: colors.partner, dotInk: colors.ink }
      : null,
    // Until the calendar is read, offer no edits rather than ones that may be refused.
    canEdit: !!mine && mine.role !== 'viewer',
  };
}

const typeKeys: Record<MealType, TextKey> = {
  [MealType.Cook]: 'typeCook',
  [MealType.EatOut]: 'typeEatOut',
  [MealType.Leftovers]: 'typeLeftovers',
  [MealType.NotSure]: 'typeNotSure',
};

export const typeLabel = (type: MealType) => t(typeKeys[type]);

export const mealTitle = (meal: Pick<Meal, 'name' | 'type'>) =>
  meal.name.trim() || (meal.type === MealType.NotSure ? t('notSureYet') : t('noMealName'));

export const allDone = (items: Record<string, Item>) => {
  const list = Object.values(items);
  return list.length > 0 && list.every((i) => i.done);
};
