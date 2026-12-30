// Calendars the signed-in user was removed from, as this phone found out (ADR-0004 被移出之後). No
// Firebase here: src/data/removedCalendars.ts keeps this in a file on the phone, records a removal
// when watchMyCalendar reports the open calendar gone, and reads the old content from the Firestore
// cache. This module decides what counts as a removal, when the app stays on the removed calendar
// and when the notice is shown.
//
// - The calendar last opened is kept on the phone (lastOpen), with its members as last listed. So
//   after a restart a removal is still found even when the calendar document is no longer in the
//   cache, and the read-only view can still name the seats.
// - Removed or left? The server only tells this phone that the calendar is no longer in "calendars
//   I belong to". Leaving on this phone (leaveCalendar, or switchToInvitedCalendar leaving someone
//   else's calendar) is noted first with noteLeaving, so that disappearance is not a removal. Leaving
//   from another phone of the same account still reads as a removal (accepted gap).
// - Frozen: after a removal the app stays on that calendar, read-only, online or offline, until the
//   user moves on (moveOn). frozenOn names it; watchMyCalendar shows the 'removed' state for it.
// - Shown once: each removal has a seen flag; markSeen sets it. The record stays after moving on,
//   so the old content can still be opened read-only.
// - Rejoined: when the server lists the calendar for the user again (re-invited and accepted), the
//   record is dropped, so the app opens it as usual and a later removal is told again.

export type RemovedMember = {
  uid: string;
  name: string;
  joinedAt: number | null; // ms; null while unknown
};

export type RemovedCalendar = {
  calendarId: string;
  removedAt: number; // ms; when this phone found out, not when the owner removed them
  seen: boolean; // the user has been told
  movedOn: boolean; // the user left the read-only view for another calendar
  // The members as last listed on this phone, so the read-only view can name the seats. Empty when
  // this phone never had them.
  members: RemovedMember[];
};

export type LastOpen = { calendarId: string; members: RemovedMember[] };

export type RemovedCalendarsState = {
  lastOpen: LastOpen | null; // the calendar last confirmed open by the server
  removed: RemovedCalendar[]; // in the order they were found
};

export type RemovedCalendarsFile = {
  read: () => RemovedCalendarsState;
  save: (state: RemovedCalendarsState) => void;
};

export type RemovedCalendarsStore = {
  list: () => RemovedCalendar[];
  subscribe: (onChange: (removed: RemovedCalendar[]) => void) => () => void;
  // The calendar last confirmed open, kept across restarts; null when none.
  rememberedOpen: () => string | null;
  // The server confirmed this calendar open.
  rememberOpen: (calendarId: string) => void;
  // The members of a calendar as last listed; kept on the phone for the remembered calendar.
  noteMembers: (calendarId: string, members: RemovedMember[]) => void;
  // Call before leaving a calendar on this phone.
  noteLeaving: (calendarId: string) => void;
  // True, once, if the calendar was left on this phone; the leave is then forgotten.
  takeLeaving: (calendarId: string) => boolean;
  // Keeps a removal unseen and frozen, with the members last noted. A calendar already on the list
  // keeps its record as it is.
  record: (calendarId: string) => void;
  markSeen: (calendarId: string) => void;
  // The removed calendar the app stays on, read-only, or null.
  frozenOn: () => string | null;
  // The user leaves the read-only view; also counts as seen.
  moveOn: (calendarId: string) => void;
  isRemoved: (calendarId: string) => boolean;
  // The server lists these calendars for the user: forget removals undone by joining again. A leave
  // that is rejected is forgotten by the leave function itself (takeLeaving), not here: a snapshot
  // already on its way can still list the calendar right after the leave is noted.
  stillMember: (calendarIds: string[]) => void;
};

const EMPTY: RemovedCalendarsState = { lastOpen: null, removed: [] };

const sameMembers = (a: RemovedMember[], b: RemovedMember[]) => JSON.stringify(a) === JSON.stringify(b);

export function createRemovedCalendarsStore(
  file: RemovedCalendarsFile,
  { now = Date.now, reportError = warn }: { now?: () => number; reportError?: (error: unknown) => void } = {},
): RemovedCalendarsStore {
  let state: RemovedCalendarsState | null = null; // read on first use
  const leaving = new Set<string>(); // in memory; a leave also clears lastOpen on the phone
  const lastMembers = new Map<string, RemovedMember[]>();
  const listeners = new Set<(removed: RemovedCalendar[]) => void>();

  const current = (): RemovedCalendarsState => {
    if (state === null) {
      try {
        state = file.read();
      } catch (error) {
        reportError(error);
        state = EMPTY;
      }
    }
    return state;
  };

  const change = (next: RemovedCalendarsState) => {
    const removedChanged = next.removed !== current().removed;
    state = next;
    try {
      file.save(next);
    } catch (error) {
      // Only the copy on the phone is lost; this run keeps it.
      reportError(error);
    }
    if (removedChanged) listeners.forEach((listener) => listener(next.removed));
  };

  const setRemoved = (removed: RemovedCalendar[]) => change({ ...current(), removed });
  const forgetOpen = (calendarId: string) => {
    if (current().lastOpen?.calendarId === calendarId) change({ ...current(), lastOpen: null });
  };

  return {
    list: () => current().removed,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    rememberedOpen: () => current().lastOpen?.calendarId ?? null,
    rememberOpen: (calendarId) => {
      const { lastOpen } = current();
      const members = lastMembers.get(calendarId) ?? (lastOpen?.calendarId === calendarId ? lastOpen.members : []);
      if (lastOpen?.calendarId === calendarId && sameMembers(lastOpen.members, members)) return;
      change({ ...current(), lastOpen: { calendarId, members } });
    },
    noteMembers: (calendarId, members) => {
      lastMembers.set(calendarId, members);
      const { lastOpen } = current();
      if (lastOpen?.calendarId === calendarId && !sameMembers(lastOpen.members, members)) {
        change({ ...current(), lastOpen: { calendarId, members } });
      }
    },
    noteLeaving: (calendarId) => {
      leaving.add(calendarId);
      // A restart before the server confirms the leave must not read it as a removal.
      forgetOpen(calendarId);
    },
    takeLeaving: (calendarId) => leaving.delete(calendarId),
    record: (calendarId) => {
      const { lastOpen, removed } = current();
      if (removed.some((r) => r.calendarId === calendarId)) {
        forgetOpen(calendarId);
        return;
      }
      const members =
        lastMembers.get(calendarId) ?? (lastOpen?.calendarId === calendarId ? lastOpen.members : []);
      change({
        lastOpen: lastOpen?.calendarId === calendarId ? null : lastOpen,
        removed: [...removed, { calendarId, removedAt: now(), seen: false, movedOn: false, members }],
      });
    },
    markSeen: (calendarId) => {
      if (!current().removed.some((r) => r.calendarId === calendarId && !r.seen)) return;
      setRemoved(current().removed.map((r) => (r.calendarId === calendarId ? { ...r, seen: true } : r)));
    },
    frozenOn: () => [...current().removed].reverse().find((r) => !r.movedOn)?.calendarId ?? null,
    moveOn: (calendarId) => {
      if (!current().removed.some((r) => r.calendarId === calendarId && !r.movedOn)) return;
      setRemoved(
        current().removed.map((r) => (r.calendarId === calendarId ? { ...r, seen: true, movedOn: true } : r)),
      );
    },
    isRemoved: (calendarId) => current().removed.some((r) => r.calendarId === calendarId),
    stillMember: (calendarIds) => {
      const next = current().removed.filter((r) => !calendarIds.includes(r.calendarId));
      if (next.length !== current().removed.length) setRemoved(next);
    },
  };
}

// The removal to tell the user about now: the oldest one not yet seen.
export const unseenRemoval = (removed: RemovedCalendar[]): RemovedCalendar | null =>
  removed.find((r) => !r.seen) ?? null;

const parseMembers = (data: unknown): RemovedMember[] =>
  Array.isArray(data)
    ? data.flatMap((m: Partial<RemovedMember> | null) =>
        typeof m?.uid === 'string' && typeof m?.name === 'string'
          ? [{ uid: m.uid, name: m.name, joinedAt: typeof m.joinedAt === 'number' ? m.joinedAt : null }]
          : [],
      )
    : [];

// Reads the saved state, keeping only well-formed parts, so a damaged file reads as less known
// rather than breaking the app.
export function parseRemovedCalendarsState(data: unknown): RemovedCalendarsState {
  const stored = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  const lastOpen = stored.lastOpen as Partial<LastOpen> | null | undefined;
  const removed = Array.isArray(stored.removed) ? stored.removed : [];
  return {
    lastOpen:
      typeof lastOpen?.calendarId === 'string'
        ? { calendarId: lastOpen.calendarId, members: parseMembers(lastOpen.members) }
        : null,
    removed: removed.flatMap((r): RemovedCalendar[] => {
      if (typeof r?.calendarId !== 'string' || typeof r?.removedAt !== 'number') return [];
      return [
        {
          calendarId: r.calendarId,
          removedAt: r.removedAt,
          seen: r.seen === true,
          movedOn: r.movedOn === true,
          members: parseMembers(r.members),
        },
      ];
    }),
  };
}

function warn(error: unknown) {
  console.warn('Saving or reading removed calendars failed', error);
}
