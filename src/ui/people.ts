import { createContext, useCallback, useContext } from 'react';

import type { AuthUser } from '../auth/useAuthUser';
import type { CalendarInfo } from '../calendar/calendarInfo';
import { DEFAULT_MEMBER_NAME } from '../calendar/myCalendar';
import { can } from '../calendar/permissions';
import { COLOR1_FILL, DEFAULT_LOOK } from '../model/appearanceDefaults';
import { MealColor, MealType, MemberPicture, Role, type HexColor, type Item, type ListColor, type Meal } from '../model/mealPlan';
import { t, type TextKey } from './i18n';
import { colors } from './theme';

// The front end is designed for two people (ADR-0001): you and the first other member.

export type Person = {
  uid: string;
  name: string;
  initial: string;
  dot: string; // their colour
  dotInk: string; // text on their colour
  picture: MemberPicture;
  faceBg: string; // behind their initial or picture: see faceBgOf
  listColors: Record<ListColor, HexColor>; // their list backgrounds: their own, else the calendar's (ADR-0014)
};

export type People = {
  me: Person;
  partner: Person | null;
  myRole: Role | null; // null until the calendar is read, or after being removed
  partnerRole: Role | null;
  canEdit: boolean;
};

const initialOf = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? '?';

// Dark text on a light dot, white on a dark one.
export const inkOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? colors.ink : colors.onDark;
};

// Half way to white: the design's partnerSoft (#F3E2F6) is about this tint of its partner colour.
export const softOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round((c + 255) / 2);
  const rgb = (mix((n >> 16) & 255) << 16) | (mix((n >> 8) & 255) << 8) | mix(n & 255);
  return `#${rgb.toString(16).padStart(6, '0').toUpperCase()}`;
};

// A picture sits on a pale tint of the person's colour, so the grey Komodo dragons show on dark
// colours too; the initial sits on the colour itself.
export const faceBgOf = (dot: string, picture: MemberPicture) => {
  if (picture === MemberPicture.Letter) return dot;
  const n = parseInt(dot.slice(1), 16);
  const mix = (c: number) => Math.round(c * 0.3 + 255 * 0.7);
  const rgb = (mix((n >> 16) & 255) << 16) | (mix((n >> 8) & 255) << 8) | mix(n & 255);
  return `#${rgb.toString(16).padStart(6, '0').toUpperCase()}`;
};

// The colour a meal's tint token stands for, in its owner's list backgrounds.
export const fillOf = (owner: Pick<Person, 'listColors'>, color: MealColor): HexColor =>
  color === MealColor.Color1 ? COLOR1_FILL : owner.listColors[color];

// calendar is null while it is still loading. colorOf gives each member's colour as set in settings;
// sharedListColors are the calendar's list backgrounds, for anyone who has not picked their own.
export function buildPeople(
  calendar: CalendarInfo | null,
  user: AuthUser,
  colorOf: (uid: string) => string | undefined = () => undefined,
  sharedListColors: Record<ListColor, HexColor> = DEFAULT_LOOK.listColors,
): People {
  const myDot = colorOf(user.uid) ?? colors.me;
  const mine = calendar?.members.find((m) => m.uid === user.uid);
  const other = calendar?.members.find((m) => m.uid !== user.uid);
  // A guest has not given a name yet; their calendar holds a placeholder (DEFAULT_MEMBER_NAME).
  const myName = user.isGuest ? t('you') : mine?.name || user.displayName || user.email || '';
  const myRole = calendar?.myRole ?? null;
  const myPicture = mine?.picture ?? MemberPicture.Letter;
  const theirDot = other ? (colorOf(other.uid) ?? colors.partner) : '';
  return {
    me: {
      uid: user.uid,
      name: myName,
      initial: initialOf(myName),
      dot: myDot,
      dotInk: inkOn(myDot),
      picture: myPicture,
      faceBg: faceBgOf(myDot, myPicture),
      listColors: { ...sharedListColors, ...mine?.listColors },
    },
    partner: other
      ? {
          uid: other.uid,
          name: other.name,
          initial: initialOf(other.name),
          dot: theirDot,
          dotInk: inkOn(theirDot),
          picture: other.picture,
          faceBg: faceBgOf(theirDot, other.picture),
          listColors: { ...sharedListColors, ...other.listColors },
        }
      : null,
    myRole,
    partnerRole: other?.role ?? null,
    // Until the calendar is read, offer no edits rather than ones that may be refused.
    canEdit: can(myRole, 'editPlans'),
  };
}

// The name to join someone's calendar with. A guest shows as "You" only to themselves: the calendar gets
// the placeholder, which useMyNameInCalendar replaces once they have an account (ADR-0011).
export const nameForOthers = (user: AuthUser, people: People) =>
  user.isGuest ? DEFAULT_MEMBER_NAME : people.me.name;

const typeKeys: Record<MealType, TextKey> = {
  [MealType.Cook]: 'typeCook',
  [MealType.EatOut]: 'typeEatOut',
  [MealType.Leftovers]: 'typeLeftovers',
  [MealType.NotSure]: 'typeNotSure',
};

// What the calendar calls each type when someone renamed it in settings (MainScreen fills it in).
export const typeName: Partial<Record<MealType, string>> = {};

export const typeLabel = (type: MealType) => typeName[type] || t(typeKeys[type]);
// The built-in name, shown as the hint while renaming.
export const defaultTypeLabel = (type: MealType) => t(typeKeys[type]);

// A plan with no name shows its type's name when "Show the type for plans with no name" is on in
// Settings, and nothing when it is off: the type icon is there either way.
export const ShowTypeNames = createContext(false);

export const mealTitle = (meal: Pick<Meal, 'name' | 'type'>, showTypeNames: boolean) =>
  meal.name.trim() || (showTypeNames ? typeLabel(meal.type) : '');

export function useMealTitle() {
  const showTypeNames = useContext(ShowTypeNames);
  return useCallback((meal: Pick<Meal, 'name' | 'type'>) => mealTitle(meal, showTypeNames), [showTypeNames]);
}

// For screen readers: the title, if any, then the type, without saying the type twice.
export const mealLabel = (title: string, type: string) => (title && title !== type ? `${title}, ${type}` : type);

export const allDone = (items: Record<string, Item>) => {
  const list = Object.values(items);
  return list.length > 0 && list.every((i) => i.done);
};
