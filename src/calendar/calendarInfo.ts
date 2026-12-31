import { MealColor, MemberPicture, Role, type HexColor, type ListColor } from '../model/mealPlan';
import { DEFAULT_MEMBER_NAME } from './myCalendar';

// The members of a calendar and the signed-in user's role, read from the calendar document
// (ADR-0004). No Firebase here; src/data/calendars.ts listens and passes the document data in.

export type MemberEntry = {
  uid: string;
  role: Role;
  name: string;
  joinedAt: number | null; // ms; null while unknown
  picture: MemberPicture; // Letter when none is chosen or the stored value is unknown
  listColors: Partial<Record<ListColor, HexColor>>; // their own list backgrounds; only valid ones
};

export type CalendarInfo = {
  ownerUid: string | null;
  myRole: Role | null; // null when the signed-in user is not a member
  members: MemberEntry[]; // in the order they joined
};

export type CalendarListing = CalendarInfo & {
  fromServer: boolean; // false while it comes from the local cache only
};

export type ListenCalendar = (
  calendarId: string,
  uid: string,
  onChange: (listing: CalendarListing) => void,
  onError: (error: unknown) => void,
) => () => void;

const millis = (value: unknown): number | null =>
  typeof (value as { toMillis?: unknown })?.toMillis === 'function'
    ? (value as { toMillis: () => number }).toMillis()
    : null;

const PICTURES = new Set<string>(Object.values(MemberPicture));

const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const LIST_COLORS: ListColor[] = [MealColor.Color2, MealColor.Color3, MealColor.Color4, MealColor.Color5];
const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);

const readListColors = (stored: unknown): Partial<Record<ListColor, HexColor>> => {
  const map = isMap(stored) ? stored : {};
  return Object.fromEntries(
    LIST_COLORS.filter((c) => isHex(map[c])).map((c) => [c, (map[c] as string).toUpperCase()]),
  );
};

// Tolerates malformed member entries, which the owner can write (known gap in ADR-0004), and
// reads them the way Security Rules do: everyone in memberUids is a member, and only ownerUid is the
// owner. So an entry that is missing or not a map reads as a viewer with the default name, an
// unknown role as a viewer, and 'owner' on anyone but ownerUid as an editor (Rules let them edit but
// not manage sharing, and they may leave).
export function readCalendar(data: unknown, uid: string): CalendarInfo {
  if (!isMap(data)) return { ownerUid: null, myRole: null, members: [] };
  const ownerUid = typeof data.ownerUid === 'string' ? data.ownerUid : null;
  const memberUids = Array.isArray(data.memberUids)
    ? data.memberUids.filter((u): u is string => typeof u === 'string')
    : [];
  const entries = isMap(data.members) ? data.members : {};

  const roleOf = (memberUid: string, stored: unknown): Role => {
    if (memberUid === ownerUid) return Role.Owner;
    if (stored === Role.Editor || stored === Role.Owner) return Role.Editor;
    return Role.Viewer;
  };

  const members = memberUids
    .map((memberUid): MemberEntry => {
      const entry = isMap(entries[memberUid]) ? entries[memberUid] : {};
      return {
        uid: memberUid,
        role: roleOf(memberUid, entry.role),
        name: typeof entry.name === 'string' && entry.name !== '' ? entry.name : DEFAULT_MEMBER_NAME,
        joinedAt: millis(entry.joinedAt),
        picture:
          typeof entry.picture === 'string' && PICTURES.has(entry.picture)
            ? (entry.picture as MemberPicture)
            : MemberPicture.Letter,
        listColors: readListColors(entry.listColors),
      };
    })
    .sort((a, b) => (a.joinedAt ?? Infinity) - (b.joinedAt ?? Infinity));

  return { ownerUid, myRole: members.find((m) => m.uid === uid)?.role ?? null, members };
}
