// Calendars the signed-in user was removed from, as this phone found out (ADR-0004 停止共用). No
// Firebase here: src/data/removedCalendars.ts keeps the list in a file on the phone, records a
// removal when watchMyCalendar reports the open calendar gone, and reads the old content from the
// Firestore cache. This module decides what counts as a removal and when the notice is shown.
//
// - Removed or left? The server only tells this phone that the calendar is no longer in "calendars
//   I belong to". Leaving on this phone (leaveCalendar, or switchToInvitedCalendar leaving someone
//   else's calendar) is noted first with noteLeaving, so that disappearance is not a removal and gets
//   no notice. Leaving from another phone of the same account still reads as a removal (accepted gap).
// - Shown once: each removal is kept with a seen flag, per Firebase app and user. markSeen sets it;
//   the record itself stays, so the old content can still be opened read-only afterwards.
// - Rejoined: when the server lists the calendar for the user again (re-invited and accepted), the
//   record is dropped, so a later removal is told again.

export type RemovedMember = {
  uid: string;
  name: string;
  joinedAt: number | null; // ms; null while unknown
};

export type RemovedCalendar = {
  calendarId: string;
  removedAt: number; // ms; when this phone found out, not when the owner removed them
  seen: boolean; // the user has been told
  // The members as last downloaded, so the read-only view can name the seats. Empty when the
  // calendar was no longer in the cache.
  members: RemovedMember[];
};

export type RemovedCalendarsFile = {
  read: () => RemovedCalendar[];
  save: (removed: RemovedCalendar[]) => void;
};

export type RemovedCalendarsStore = {
  list: () => RemovedCalendar[]; // in the order they were found
  subscribe: (onChange: (removed: RemovedCalendar[]) => void) => () => void;
  // Call before leaving a calendar on this phone.
  noteLeaving: (calendarId: string) => void;
  // True, once, if the calendar was left on this phone; the leave is then forgotten.
  takeLeaving: (calendarId: string) => boolean;
  // Remembers, in memory, the members of a calendar as last listed, for record.
  noteMembers: (calendarId: string, members: RemovedMember[]) => void;
  // Keeps a removal unseen, with the members last noted. A calendar already on the list keeps its
  // record as it is.
  record: (calendarId: string) => void;
  markSeen: (calendarId: string) => void;
  isRemoved: (calendarId: string) => boolean;
  // The server lists these calendars for the user: forget leaves that did not happen (e.g. the leave
  // was rejected) and removals that were undone by joining again.
  stillMember: (calendarIds: string[]) => void;
};

export function createRemovedCalendarsStore(
  file: RemovedCalendarsFile,
  { now = Date.now, reportError = warn }: { now?: () => number; reportError?: (error: unknown) => void } = {},
): RemovedCalendarsStore {
  let removed: RemovedCalendar[] | null = null; // read on first use
  const leaving = new Set<string>(); // kept in memory only; see noteLeaving in ADR-0004
  const lastMembers = new Map<string, RemovedMember[]>();
  const listeners = new Set<(removed: RemovedCalendar[]) => void>();

  const current = (): RemovedCalendar[] => {
    if (removed === null) {
      try {
        removed = file.read();
      } catch (error) {
        reportError(error);
        removed = [];
      }
    }
    return removed;
  };

  const change = (next: RemovedCalendar[]) => {
    removed = next;
    try {
      file.save(next);
    } catch (error) {
      // Only the record on the phone is lost; this run keeps it.
      reportError(error);
    }
    listeners.forEach((listener) => listener(next));
  };

  return {
    list: current,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    noteLeaving: (calendarId) => {
      leaving.add(calendarId);
    },
    takeLeaving: (calendarId) => leaving.delete(calendarId),
    noteMembers: (calendarId, members) => {
      lastMembers.set(calendarId, members);
    },
    record: (calendarId) => {
      if (current().some((r) => r.calendarId === calendarId)) return;
      const members = lastMembers.get(calendarId) ?? [];
      change([...current(), { calendarId, removedAt: now(), seen: false, members }]);
    },
    markSeen: (calendarId) => {
      if (!current().some((r) => r.calendarId === calendarId && !r.seen)) return;
      change(current().map((r) => (r.calendarId === calendarId ? { ...r, seen: true } : r)));
    },
    isRemoved: (calendarId) => current().some((r) => r.calendarId === calendarId),
    stillMember: (calendarIds) => {
      calendarIds.forEach((id) => leaving.delete(id));
      const next = current().filter((r) => !calendarIds.includes(r.calendarId));
      if (next.length !== current().length) change(next);
    },
  };
}

// The removal to tell the user about now: the oldest one not yet seen.
export const unseenRemoval = (removed: RemovedCalendar[]): RemovedCalendar | null =>
  removed.find((r) => !r.seen) ?? null;

// Reads a saved list, keeping only well-formed records, so a damaged file reads as fewer removals
// rather than breaking the app.
export function parseRemovedCalendars(data: unknown): RemovedCalendar[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((r): RemovedCalendar[] => {
    if (typeof r?.calendarId !== 'string' || typeof r?.removedAt !== 'number') return [];
    const members: RemovedMember[] = Array.isArray(r.members)
      ? r.members.flatMap((m: Partial<RemovedMember> | null) =>
          typeof m?.uid === 'string' && typeof m?.name === 'string'
            ? [{ uid: m.uid, name: m.name, joinedAt: typeof m.joinedAt === 'number' ? m.joinedAt : null }]
            : [],
        )
      : [];
    return [{ calendarId: r.calendarId, removedAt: r.removedAt, seen: r.seen === true, members }];
  });
}

function warn(error: unknown) {
  console.warn('Saving or reading removed calendars failed', error);
}
