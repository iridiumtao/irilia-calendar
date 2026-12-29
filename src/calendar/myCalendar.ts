// Finds the signed-in user's calendar, creating it on first sign-in (ADR-0004). No Firebase here:
// src/data/calendars.ts provides the Firestore side, so this logic is tested without it.

// Shown to other members when the account has no display name, e.g. updateProfile failed during
// sign-up and the app was reopened.
export const DEFAULT_MEMBER_NAME = '成員';

// One calendar the user belongs to, as the listener sees it.
export type CalendarEntry = {
  id: string;
  joinedAt: number | null; // ms; the user's own member entry
  pendingWrite: boolean; // has a local write the server has not confirmed yet
};

export type CalendarsSnapshot = {
  calendars: CalendarEntry[];
  fromServer: boolean; // false when the list came from the local cache only
};

export type CalendarState =
  | { status: 'loading' } // waiting for the server, or for a new calendar to be confirmed
  | { status: 'ready'; calendarId: string }
  | { status: 'error'; retry: () => void };

export type MyCalendarDeps = {
  listen: (
    uid: string,
    onSnapshot: (snapshot: CalendarsSnapshot) => void,
    onError: (error: unknown) => void,
  ) => () => void;
  create: (uid: string, name: string) => Promise<void>;
  findOnServer: (uid: string) => Promise<CalendarEntry[]>;
};

// One calendar per user for now; after accepting an invite there can be two, and the one joined
// last is open (ADR-0004).
export function pickCalendar(calendars: CalendarEntry[]): CalendarEntry | null {
  return calendars.reduce<CalendarEntry | null>(
    (best, c) => (best === null || (c.joinedAt ?? 0) > (best.joinedAt ?? 0) ? c : best),
    null,
  );
}

const sameState = (a: CalendarState | null, b: CalendarState) =>
  a !== null &&
  a.status === b.status &&
  (a.status !== 'ready' || b.status !== 'ready' || a.calendarId === b.calendarId);

// Watches one sign-in session. Returns stop; after it, every late callback is ignored.
//
// - A calendar already in the cache opens at once, offline too.
// - An empty cache is not "no calendar": it waits for the server, so an offline phone never
//   creates a second, empty calendar.
// - The calendar is created only when the server says there is none, and at most once per
//   session. Its id is the uid, so two phones signing in at once write the same document; the
//   later write is rejected by Security Rules, and that phone asks the server again and opens
//   the calendar the other phone created.
// - A new calendar is ready only once the server confirms it, not when the local write shows up.
// - The name is read when creating, so a name update does not restart anything.
export function watchMyCalendar(
  deps: MyCalendarDeps,
  uid: string,
  nameOf: () => string,
  onState: (state: CalendarState) => void,
): () => void {
  let active = true;
  let unsubscribe: (() => void) | null = null;
  let created = false; // tried in this session; only retry() tries again
  let failed = false;
  let readyId: string | null = null;
  let last: CalendarState | null = null;

  const emit = (state: CalendarState) => {
    if (!active || sameState(last, state)) return;
    last = state;
    onState(state);
  };

  const open = (calendarId: string) => {
    failed = false;
    readyId = calendarId;
    emit({ status: 'ready', calendarId });
  };

  const fail = () => {
    failed = true;
    readyId = null;
    emit({ status: 'error', retry });
  };

  async function recoverFromRejectedCreate() {
    try {
      const found = pickCalendar(await deps.findOnServer(uid));
      // The listener may have opened the calendar meanwhile; never replace that with an error.
      if (!active || readyId !== null) return;
      if (found) open(found.id);
      else fail();
    } catch {
      if (active && readyId === null) fail();
    }
  }

  function create() {
    created = true;
    deps.create(uid, nameOf()).catch(() => {
      if (active) void recoverFromRejectedCreate();
    });
  }

  function onSnapshot(snapshot: CalendarsSnapshot) {
    if (!active) return;
    const picked = pickCalendar(snapshot.calendars);
    if (picked && (!picked.pendingWrite || picked.id === readyId)) {
      open(picked.id);
      return;
    }
    if (failed) return;
    readyId = null;
    // Phase 2: check for an invite to this user's email before creating (ADR-0004).
    if (!picked && snapshot.fromServer && !created) create();
    emit({ status: 'loading' });
  }

  function subscribe() {
    unsubscribe?.();
    unsubscribe = deps.listen(uid, onSnapshot, () => {
      if (active) fail();
    });
  }

  function retry() {
    if (!active) return;
    failed = false;
    created = false;
    emit({ status: 'loading' });
    subscribe();
  }

  emit({ status: 'loading' });
  subscribe();

  return () => {
    active = false;
    unsubscribe?.();
  };
}
