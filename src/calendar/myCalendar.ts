// Finds the signed-in user's calendar, creating it on first sign-in (ADR-0004). No Firebase here:
// src/data/calendars.ts provides the Firestore side, so this logic is tested without it.

import type { InviteEntry } from '../model/mealPlan';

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
  | {
      // First sign-in with pending invites to the user's email: they choose (ADR-0004). Show who
      // each invite is from (invitedByEmail); never accept on their behalf.
      status: 'invited';
      invites: InviteEntry[];
      // Joins the invite's calendar; it opens once the server confirms. Rejects with
      // EmailNotVerifiedError until the email is verified, or with the server's error, e.g. the
      // owner cancelled the invite meanwhile.
      accept: (invite: InviteEntry) => Promise<void>;
      startOwnCalendar: () => void;
    }
  | { status: 'error'; retry: () => void };

// Accepting an invite needs a verified email (Security Rules check the sign-in token).
export class EmailNotVerifiedError extends Error {
  constructor() {
    super('Verify your email before accepting an invite');
    this.name = 'EmailNotVerifiedError';
  }
}

export type MyCalendarDeps = {
  listen: (
    uid: string,
    onSnapshot: (snapshot: CalendarsSnapshot) => void,
    onError: (error: unknown) => void,
  ) => () => void;
  create: (uid: string, name: string) => Promise<void>;
  findOnServer: (uid: string) => Promise<CalendarEntry[]>;
  findInvites: (email: string) => Promise<InviteEntry[]>; // pending invites, from the server
  accept: (uid: string, name: string, invite: InviteEntry) => Promise<void>;
  // Refreshes the sign-in so a just-verified email counts; resolves whether it is verified.
  ensureVerifiedEmail: () => Promise<boolean>;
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
  a.status !== 'invited' &&
  (a.status !== 'ready' || b.status !== 'ready' || a.calendarId === b.calendarId);

// Watches one sign-in session. Returns stop; after it, every late callback is ignored.
//
// - A calendar already in the cache opens at once, offline too.
// - An empty cache is not "no calendar": it waits for the server, so an offline phone never
//   creates a second, empty calendar.
// - The calendar is created only when the server says there is none, and at most once per
//   session. Before creating, it asks the server once for pending invites to the user's email; if
//   there are any, it waits for the user to accept one or start their own calendar. Its id is the uid, so two phones signing in at once write the same document; the
//   later write is rejected by Security Rules, and that phone asks the server again and opens
//   the calendar the other phone created.
// - A new calendar is ready only once the server confirms it, not when the local write shows up.
// - The name is read when creating, so a name update does not restart anything.
export function watchMyCalendar(
  deps: MyCalendarDeps,
  user: { uid: string; email: string | null },
  nameOf: () => string,
  onState: (state: CalendarState) => void,
): () => void {
  const { uid, email } = user;
  let active = true;
  let unsubscribe: (() => void) | null = null;
  let created = false; // tried in this session; only retry() tries again
  let checkedInvites = false; // asked the server for invites; only retry() asks again
  let invited: CalendarState | null = null; // waiting for the user to choose
  let failed = false;
  let readyId: string | null = null;
  let hadCalendar = false; // a calendar was open; kept while a cached list hides it, until the server answers
  let last: CalendarState | null = null;

  const emit = (state: CalendarState) => {
    if (!active || sameState(last, state)) return;
    last = state;
    onState(state);
  };

  const open = (calendarId: string) => {
    failed = false;
    invited = null;
    readyId = calendarId;
    hadCalendar = true;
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
    invited = null;
    deps.create(uid, nameOf()).catch(() => {
      if (active) void recoverFromRejectedCreate();
    });
  }

  async function accept(invite: InviteEntry) {
    if (!(await deps.ensureVerifiedEmail())) throw new EmailNotVerifiedError();
    await deps.accept(uid, nameOf(), invite);
  }

  function startOwnCalendar() {
    if (!active || invited === null) return;
    create();
    emit({ status: 'loading' });
  }

  async function checkInvitesThenCreate() {
    checkedInvites = true;
    if (!email) {
      create();
      return;
    }
    try {
      const invites = await deps.findInvites(email);
      if (!active || readyId !== null || failed) return;
      if (invites.length === 0) {
        create();
        return;
      }
      invited = { status: 'invited', invites, accept, startOwnCalendar };
      emit(invited);
    } catch {
      if (active && readyId === null) fail();
    }
  }

  function onSnapshot(snapshot: CalendarsSnapshot) {
    if (!active) return;
    const picked = pickCalendar(snapshot.calendars);
    if (picked && (!picked.pendingWrite || picked.id === readyId)) {
      open(picked.id);
      return;
    }
    if (failed) return;
    // The server no longer lists the open calendar: the user left or was removed. Start over as on a
    // first sign-in, so they get an invite waiting for them or their own calendar (ADR-0004).
    // A cached empty list may come first; hadCalendar remembers the open calendar until then.
    if (hadCalendar && !picked && snapshot.fromServer) {
      hadCalendar = false;
      created = false;
      checkedInvites = false;
    }
    readyId = null;
    if (invited !== null) return; // the user is choosing; a later snapshot does not change that
    if (!picked && snapshot.fromServer && !created && !checkedInvites) void checkInvitesThenCreate();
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
    checkedInvites = false;
    invited = null;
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
