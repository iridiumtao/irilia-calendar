// Finds the signed-in user's calendar, creating it on first sign-in (ADR-0006). No Firebase here:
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
  closed?: boolean; // the owner gave it up to join another calendar; never opened
};

export type CalendarsSnapshot = {
  calendars: CalendarEntry[];
  fromServer: boolean; // false when the list came from the local cache only
};

export type CalendarState =
  | { status: 'loading' } // waiting for the server, or for a new calendar to be confirmed
  | { status: 'ready'; calendarId: string }
  | {
      // First sign-in with pending invites to the user's email: they choose (ADR-0006). Show who
      // each invite is from (invitedByEmail); never accept on their behalf.
      status: 'invited';
      invites: InviteEntry[];
      // Joins the invite's calendar; it opens once the server confirms. Rejects with
      // EmailNotVerifiedError until the email is verified, or with the server's error, e.g. the
      // owner cancelled or resent the invite meanwhile; then a new 'invited' state follows with the
      // current invites, and the user can choose again. Only one choice runs at a time: while an
      // accept is in flight, or after startOwnCalendar, accept rejects with ChoiceInProgressError
      // and startOwnCalendar does nothing.
      accept: (invite: InviteEntry) => Promise<void>;
      startOwnCalendar: () => void;
    }
  | {
      // Removed from this calendar (ADR-0008): the app stays on it, read-only, online or
      // offline, until the user moves on. Show what was downloaded with readRemovedCalendar and the
      // record from useRemovedCalendars; offer no edits. moveOn continues as on a first sign-in: an
      // invite waiting for them, their own calendar, or a new one. Joining this calendar again (from
      // another phone, or re-invited and accepted) opens it as usual.
      status: 'removed';
      calendarId: string;
      moveOn: () => void;
    }
  | { status: 'error'; retry: () => void };

// The user already chose on this prompt: an accept is in flight, or they started their own calendar.
export class ChoiceInProgressError extends Error {
  constructor() {
    super('Another choice on this invite prompt is already in progress');
    this.name = 'ChoiceInProgressError';
  }
}

// Accepting an invite needs a verified email (Security Rules check the sign-in token), unless it was
// found by its code.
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
  // Opens the user's own closed calendar again, for when they have no other calendar left.
  reopen: (uid: string) => Promise<void>;
  // The calendar that was open is no longer in the server's list: the user left it or was removed
  // (ADR-0008). Called once per disappearance. src/data/calendars.ts records it as a
  // removal, which frozenOn then names, unless the user left on this phone.
  gone?: (uid: string, calendarId: string) => void;
  // The calendar last confirmed open, kept on the phone, so a removal is found after a restart even
  // when the calendar is no longer in the cache. rememberOpen is called when the server confirms one.
  rememberedOpen?: (uid: string) => string | null;
  rememberOpen?: (uid: string, calendarId: string) => void;
  // The removed calendar the app stays on, or null; moveOn leaves it for good.
  frozenOn?: (uid: string) => string | null;
  moveOn?: (uid: string, calendarId: string) => void;
  // A switch to an invited calendar on its way (src/calendar/switchTracker.ts). While it is, a list
  // without the open calendar is the switch showing locally, not the user having no calendar.
  switches?: { active: () => boolean; onSettled: (listener: () => void) => () => void };
};

// One calendar per user for now; after accepting an invite there can be two, and the one joined
// last is open (ADR-0004). A closed calendar is never picked.
export function pickCalendar(calendars: CalendarEntry[]): CalendarEntry | null {
  return calendars.filter((c) => !c.closed).reduce<CalendarEntry | null>(
    (best, c) => (best === null || (c.joinedAt ?? 0) > (best.joinedAt ?? 0) ? c : best),
    null,
  );
}

const sameState = (a: CalendarState | null, b: CalendarState) =>
  a !== null &&
  a.status === b.status &&
  a.status !== 'invited' &&
  (a.status !== 'ready' || b.status !== 'ready' || a.calendarId === b.calendarId) &&
  (a.status !== 'removed' || b.status !== 'removed' || a.calendarId === b.calendarId);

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
// - When the server stops listing the calendar last open (kept on the phone across restarts),
//   deps.gone is told once. Left on this phone: this starts over as on a first sign-in. Removed: it
//   stays on that calendar in the 'removed' state, online or offline, until the user moves on.
// - The name and email are read when used, so an update does not restart anything: a guest who creates
//   an account keeps their uid but gains an email that may have invites (ADR-0011).
export function watchMyCalendar(
  deps: MyCalendarDeps,
  user: { uid: string; email: string | null },
  nameOf: () => string,
  onState: (state: CalendarState) => void,
): () => void {
  const { uid } = user;
  let active = true;
  let unsubscribe: (() => void) | null = null;
  let created = false; // tried in this session; only retry() tries again
  let checkedInvites = false; // asked the server for invites; only retry() asks again
  let invited: CalendarState | null = null; // waiting for the user to choose
  let choosing = false; // an accept is in flight; no other choice until it fails
  let failed = false;
  let readyId: string | null = null;
  let hadCalendar = false; // a calendar was open; kept while a cached list hides it, until the server answers
  // The calendar last confirmed open, until the server stops listing it; kept on the phone.
  let lastOpenId: string | null = deps.rememberedOpen?.(uid) ?? null;
  let last: CalendarState | null = null;
  let lastSnapshot: CalendarsSnapshot | null = null; // looked at again once a switch settles

  const emit = (state: CalendarState) => {
    if (!active || sameState(last, state)) return;
    last = state;
    onState(state);
  };

  // fromServer: the server's list holds it now, so it is remembered as the calendar last open.
  const open = (calendarId: string, fromServer: boolean) => {
    failed = false;
    invited = null;
    readyId = calendarId;
    hadCalendar = true;
    lastOpenId = calendarId;
    if (fromServer) deps.rememberOpen?.(uid, calendarId);
    emit({ status: 'ready', calendarId });
  };

  const removedState = (calendarId: string): CalendarState => ({
    status: 'removed',
    calendarId,
    moveOn: () => moveOn(calendarId),
  });

  function moveOn(calendarId: string) {
    if (!active) return;
    deps.moveOn?.(uid, calendarId);
    retry();
  }

  const fail = () => {
    failed = true;
    readyId = null;
    emit({ status: 'error', retry });
  };

  async function recoverFromRejectedCreate() {
    try {
      const calendars = await deps.findOnServer(uid);
      const found = pickCalendar(calendars);
      // The listener may have opened the calendar meanwhile; never replace that with an error.
      if (!active || readyId !== null) return;
      if (found) {
        open(found.id, true);
        return;
      }
      // The user closed their own calendar to join someone else's, then left that one: their own
      // calendar's id is their uid, so it cannot be created again. Open it again instead (ADR-0007).
      const closed = calendars.find((c) => c.closed && c.id === uid);
      if (!closed) {
        fail();
        return;
      }
      try {
        await deps.reopen(uid);
      } catch {
        // Another phone of this account may have reopened it first; then it is open on the server.
        const again = pickCalendar(await deps.findOnServer(uid));
        if (!active || readyId !== null) return;
        if (again) open(again.id, true);
        else fail();
        return;
      }
      if (active && readyId === null) open(closed.id, true);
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

  // Shows the prompt with these invites. A new state each time, so the UI renders the new list.
  function showInvites(invites: InviteEntry[]) {
    invited = { status: 'invited', invites, accept, startOwnCalendar };
    emit(invited);
  }

  async function accept(invite: InviteEntry) {
    if (!active || invited === null || choosing) throw new ChoiceInProgressError();
    choosing = true;
    try {
      if (!invite.code && !(await deps.ensureVerifiedEmail())) throw new EmailNotVerifiedError();
      await deps.accept(uid, nameOf(), invite);
    } catch (error) {
      choosing = false;
      // The invite may have been cancelled or resent with another role: show the current ones.
      if (!(error instanceof EmailNotVerifiedError)) void refreshInvites();
      throw error;
    }
    // Joined; the listener opens the calendar once the server has it. choosing stays set.
  }

  async function refreshInvites() {
    const current = invited;
    try {
      const invites = await deps.findInvites(user.email ?? '');
      // Skip if the user chose meanwhile, or the calendar opened.
      if (!active || choosing || invited !== current || invited === null) return;
      showInvites(invites);
    } catch {
      // Keep the prompt as it was; the user can still choose from it.
    }
  }

  function startOwnCalendar() {
    if (!active || invited === null || choosing) return;
    create();
    emit({ status: 'loading' });
  }

  async function checkInvitesThenCreate() {
    checkedInvites = true;
    const { email } = user;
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
      showInvites(invites);
    } catch {
      if (active && readyId === null) fail();
    }
  }

  function onSnapshot(snapshot: CalendarsSnapshot) {
    if (!active) return;
    lastSnapshot = snapshot;
    // Gone means not listed at all; the user's own calendar closed to join another stays listed.
    if (snapshot.fromServer && lastOpenId !== null && !snapshot.calendars.some((c) => c.id === lastOpenId)) {
      const goneId = lastOpenId;
      lastOpenId = null;
      deps.gone?.(uid, goneId);
      if (!active) return;
    }
    // Removed: stay there whatever the list says, until the user moves on. The data layer forgets
    // the removal once the server lists that calendar again, and it then opens below.
    const frozen = deps.frozenOn?.(uid) ?? null;
    if (frozen !== null) {
      readyId = null;
      hadCalendar = false;
      invited = null;
      emit(removedState(frozen));
      return;
    }
    const picked = pickCalendar(snapshot.calendars);
    // Switching: keep the open calendar until the server answers. If it refuses, the open calendar
    // comes back; if it accepts, the new one is listed and opens below.
    if (readyId !== null && !picked && deps.switches?.active()) return;
    if (picked && (!picked.pendingWrite || picked.id === readyId)) {
      open(picked.id, snapshot.fromServer);
      return;
    }
    if (failed) return;
    // The server no longer lists the open calendar: the user left or was removed. Start over as on a
    // first sign-in, so they get an invite waiting for them or their own calendar (ADR-0008).
    // A cached empty list may come first; hadCalendar remembers the open calendar until then.
    if (hadCalendar && !picked && snapshot.fromServer) {
      hadCalendar = false;
      created = false;
      checkedInvites = false;
      choosing = false; // stays set after a successful accept; the new prompt starts with no choice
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
    choosing = false;
    emit({ status: 'loading' });
    subscribe();
  }

  const frozenAtStart = deps.frozenOn?.(uid) ?? null;
  emit(frozenAtStart !== null ? removedState(frozenAtStart) : { status: 'loading' });
  subscribe();
  const stopSwitches = deps.switches?.onSettled(() => {
    if (lastSnapshot) onSnapshot(lastSnapshot);
  });

  return () => {
    active = false;
    unsubscribe?.();
    stopSwitches?.();
  };
}
