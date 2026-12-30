import { Role } from '../model/mealPlan';
import { DEFAULT_MEMBER_NAME } from './myCalendar';

// The members of a calendar and the signed-in user's role, read from the calendar document
// (ADR-0004). No Firebase here; src/data/calendars.ts listens and passes the document data in.

export type MemberEntry = {
  uid: string;
  role: Role;
  name: string;
  joinedAt: number | null; // ms; null while unknown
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

const roles = Object.values(Role) as string[];

const millis = (value: unknown): number | null =>
  typeof (value as { toMillis?: unknown })?.toMillis === 'function'
    ? (value as { toMillis: () => number }).toMillis()
    : null;

const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Tolerates malformed member entries, which the owner can write (known gap in ADR-0004): an entry
// that is not a map is left out, an unknown role can only look (viewer), a missing name shows as
// the default name. Only uids in memberUids count, since Security Rules go by memberUids.
export function readCalendar(data: unknown, uid: string): CalendarInfo {
  if (!isMap(data)) return { ownerUid: null, myRole: null, members: [] };
  const memberUids = Array.isArray(data.memberUids) ? data.memberUids.filter((u) => typeof u === 'string') : [];
  const entries = isMap(data.members) ? data.members : {};

  const members = memberUids
    .flatMap((memberUid): MemberEntry[] => {
      const entry = entries[memberUid];
      if (!isMap(entry)) return [];
      return [
        {
          uid: memberUid,
          role: roles.includes(entry.role as string) ? (entry.role as Role) : Role.Viewer,
          name: typeof entry.name === 'string' && entry.name !== '' ? entry.name : DEFAULT_MEMBER_NAME,
          joinedAt: millis(entry.joinedAt),
        },
      ];
    })
    .sort((a, b) => (a.joinedAt ?? Infinity) - (b.joinedAt ?? Infinity));

  return {
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : null,
    myRole: members.find((m) => m.uid === uid)?.role ?? null,
    members,
  };
}
