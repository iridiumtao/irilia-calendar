import type { AuthUser } from '../auth/useAuthUser';
import type { CalendarInfo } from '../calendar/calendarInfo';
import { can } from '../calendar/permissions';
import { MealType, Role, type Item, type Meal } from '../model/mealPlan';
import { t, type TextKey } from './i18n';
import { colors } from './theme';

// The front end is designed for two people (ADR-0001): you and the first other member.

export type Person = { uid: string; name: string; initial: string; dot: string; dotInk: string };

export type People = {
  me: Person;
  partner: Person | null;
  myRole: Role | null; // null until the calendar is read, or after being removed
  partnerRole: Role | null;
  canEdit: boolean;
};

const initialOf = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? '?';

// calendar is null while it is still loading.
export function buildPeople(calendar: CalendarInfo | null, user: AuthUser): People {
  const mine = calendar?.members.find((m) => m.uid === user.uid);
  const other = calendar?.members.find((m) => m.uid !== user.uid);
  const myName = mine?.name || user.displayName || user.email || '';
  const myRole = calendar?.myRole ?? null;
  return {
    me: { uid: user.uid, name: myName, initial: initialOf(myName), dot: colors.me, dotInk: colors.onDark },
    partner: other
      ? { uid: other.uid, name: other.name, initial: initialOf(other.name), dot: colors.partner, dotInk: colors.ink }
      : null,
    myRole,
    partnerRole: other?.role ?? null,
    // Until the calendar is read, offer no edits rather than ones that may be refused.
    canEdit: can(myRole, 'editPlans'),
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
