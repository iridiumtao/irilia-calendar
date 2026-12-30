import { InviteStatus, Role, type InviteEntry } from '../model/mealPlan';
import { createSwitchTracker } from './switchTracker';
import {
  ChoiceInProgressError,
  EmailNotVerifiedError,
  pickCalendar,
  watchMyCalendar,
  type CalendarEntry,
  type CalendarsSnapshot,
  type CalendarState,
  type MyCalendarDeps,
} from './myCalendar';

const UID = 'me';

type PendingCreate = { uid: string; name: string; resolve: () => void; reject: (e: unknown) => void };

type SetupOptions = {
  server?: CalendarEntry[] | Error;
  email?: string | null;
  invites?: InviteEntry[] | Error;
  verified?: boolean;
  // Stands in for the data layer's record on the phone: the calendar last open, and gone means
  // removed (the app then stays on it) rather than left.
  remembered?: string | null;
  removal?: boolean;
  switches?: MyCalendarDeps['switches'];
};

function setup(options: SetupOptions = {}) {
  const phone = { remembered: options.remembered ?? null, frozen: null as string | null };
  let onSnapshot: ((s: CalendarsSnapshot) => void) | null = null;
  let onError: ((e: unknown) => void) | null = null;
  const creates: PendingCreate[] = [];
  const unsubscribe = jest.fn();
  const deps: MyCalendarDeps = {
    listen: jest.fn((_uid, snap, err) => {
      onSnapshot = snap;
      onError = err;
      return unsubscribe;
    }),
    create: jest.fn(
      (uid: string, name: string) =>
        new Promise<void>((resolve, reject) => creates.push({ uid, name, resolve, reject })),
    ),
    findOnServer: jest.fn(async () => {
      if (options.server instanceof Error) throw options.server;
      return options.server ?? [];
    }),
    findInvites: jest.fn(async () => {
      if (options.invites instanceof Error) throw options.invites;
      return options.invites ?? [];
    }),
    accept: jest.fn(async () => {}),
    ensureVerifiedEmail: jest.fn(async () => options.verified ?? true),
    reopen: jest.fn(async () => {}),
    gone: jest.fn((_uid: string, calendarId: string) => {
      if (options.removal) phone.frozen = calendarId;
    }),
    rememberedOpen: jest.fn(() => phone.remembered),
    rememberOpen: jest.fn((_uid: string, calendarId: string) => {
      phone.remembered = calendarId;
    }),
    frozenOn: jest.fn(() => phone.frozen),
    moveOn: jest.fn(() => {
      phone.frozen = null;
    }),
    switches: options.switches,
  };
  const states: CalendarState[] = [];
  let name = 'Alex';
  const user = { uid: UID, email: options.email === undefined ? null : options.email };
  const stop = watchMyCalendar(deps, user, () => name, (s) => states.push(s));
  return {
    deps,
    phone,
    states,
    creates,
    unsubscribe,
    stop,
    setName: (n: string) => (name = n),
    snapshot: (s: CalendarsSnapshot) => onSnapshot?.(s),
    fail: (e: unknown) => onError?.(e),
    last: () => states[states.length - 1],
  };
}

const entry = (id: string, joinedAt: number | null = 1, pendingWrite = false): CalendarEntry => ({
  id,
  joinedAt,
  pendingWrite,
});
const flush = () => new Promise((r) => setImmediate(r));

const EMAIL = 'me@example.com';
const anInvite = (calendarId = 'partner'): InviteEntry => ({
  id: `${calendarId}_${EMAIL}`,
  calendarId,
  email: EMAIL,
  role: Role.Editor,
  invitedBy: calendarId,
  invitedByEmail: 'partner@example.com',
  status: InviteStatus.Pending,
  createdAt: null as never,
});

describe('pickCalendar', () => {
  test('picks the calendar the user joined most recently', () => {
    expect(pickCalendar([entry('old', 1), entry('new', 5), entry('mid', 3)])?.id).toBe('new');
  });

  test('returns null when there is none', () => {
    expect(pickCalendar([])).toBeNull();
  });
});

describe('watchMyCalendar', () => {
  test('starts loading and listens for the user', () => {
    const t = setup();
    expect(t.last()).toEqual({ status: 'loading' });
    expect(t.deps.listen).toHaveBeenCalledWith(UID, expect.any(Function), expect.any(Function));
  });

  test('a downloaded calendar opens offline without creating one', () => {
    const t = setup();
    t.snapshot({ calendars: [entry(UID)], fromServer: false });
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
    expect(t.deps.create).not.toHaveBeenCalled();
  });

  test('an empty cache waits for the server and creates nothing', () => {
    const t = setup();
    t.snapshot({ calendars: [], fromServer: false });
    expect(t.last()).toEqual({ status: 'loading' });
    expect(t.deps.create).not.toHaveBeenCalled();
  });

  test('creates the calendar once the server confirms there is none, and opens it when confirmed', () => {
    const t = setup();
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.deps.create).toHaveBeenCalledTimes(1);
    expect(t.deps.create).toHaveBeenCalledWith(UID, 'Alex');

    // The local write shows up first; it is not ready until the server confirms it.
    t.snapshot({ calendars: [entry(UID, 1, true)], fromServer: true });
    expect(t.last()).toEqual({ status: 'loading' });

    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
  });

  test('never creates twice in one session', () => {
    const t = setup();
    t.snapshot({ calendars: [], fromServer: true });
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.deps.create).toHaveBeenCalledTimes(1);
  });

  test('uses the name at the time of creating, so a later name does not restart anything', () => {
    const t = setup();
    t.setName('Alex Chen');
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.deps.create).toHaveBeenCalledWith(UID, 'Alex Chen');
    expect(t.deps.listen).toHaveBeenCalledTimes(1);
  });

  test('opens the calendar another phone created when this create is rejected', async () => {
    const t = setup({ server: [entry(UID)] });
    t.snapshot({ calendars: [], fromServer: true });
    t.creates[0].reject(new Error('permission-denied'));
    await flush();
    expect(t.deps.findOnServer).toHaveBeenCalledWith(UID);
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
  });

  test('shows an error when the create is rejected and the server has no calendar, then retries', async () => {
    const t = setup({ server: [] });
    t.snapshot({ calendars: [], fromServer: true });
    t.creates[0].reject(new Error('permission-denied'));
    await flush();
    const error = t.last();
    expect(error.status).toBe('error');

    // A snapshot after the failure does not create again by itself.
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.deps.create).toHaveBeenCalledTimes(1);
    expect(t.last().status).toBe('error');

    if (error.status === 'error') error.retry();
    expect(t.last()).toEqual({ status: 'loading' });
    expect(t.unsubscribe).toHaveBeenCalledTimes(1);
    expect(t.deps.listen).toHaveBeenCalledTimes(2);
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.deps.create).toHaveBeenCalledTimes(2);
  });

  test('a calendar the listener already opened is not replaced by a failed server check', async () => {
    const t = setup({ server: new Error('unavailable') });
    t.snapshot({ calendars: [], fromServer: true });
    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    t.creates[0].reject(new Error('permission-denied'));
    await flush();
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
  });

  test('shows an error when checking the server fails', async () => {
    const t = setup({ server: new Error('unavailable') });
    t.snapshot({ calendars: [], fromServer: true });
    t.creates[0].reject(new Error('permission-denied'));
    await flush();
    expect(t.last().status).toBe('error');
  });

  test('shows an error when the listener fails, and retry listens again', () => {
    const t = setup();
    t.fail(new Error('permission-denied'));
    const error = t.last();
    expect(error.status).toBe('error');
    if (error.status === 'error') error.retry();
    expect(t.deps.listen).toHaveBeenCalledTimes(2);
    expect(t.last()).toEqual({ status: 'loading' });
  });

  test('a calendar showing up clears an error', async () => {
    const t = setup({ server: [] });
    t.snapshot({ calendars: [], fromServer: true });
    t.creates[0].reject(new Error('permission-denied'));
    await flush();
    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
  });

  test('stays ready when the open calendar later has unsynced changes', () => {
    const t = setup();
    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    t.snapshot({ calendars: [entry(UID, 1, true)], fromServer: true });
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
  });

  test('does not repeat a state that has not changed', () => {
    const t = setup();
    t.snapshot({ calendars: [entry(UID)], fromServer: false });
    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    expect(t.states).toEqual([{ status: 'loading' }, { status: 'ready', calendarId: UID }]);
  });

  test('after stop, late callbacks are ignored and the listener is removed', async () => {
    const t = setup({ server: [entry(UID)] });
    t.snapshot({ calendars: [], fromServer: true });
    t.stop();
    expect(t.unsubscribe).toHaveBeenCalledTimes(1);
    const count = t.states.length;
    t.creates[0].reject(new Error('permission-denied'));
    await flush();
    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    t.fail(new Error('x'));
    expect(t.states).toHaveLength(count);
  });

  test('retry after stop does nothing', async () => {
    const t = setup();
    t.fail(new Error('x'));
    const error = t.last();
    t.stop();
    if (error.status === 'error') error.retry();
    expect(t.deps.listen).toHaveBeenCalledTimes(1);
  });
});

// First sign-in with an invite waiting: the user chooses to accept or start their own (ADR-0006).
describe('watchMyCalendar with invites', () => {
  test('with no calendar on the server, checks invites to the email before creating', async () => {
    const t = setup({ email: EMAIL });
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.deps.findInvites).toHaveBeenCalledWith(EMAIL);
    expect(t.deps.create).not.toHaveBeenCalled();
    await flush();
    expect(t.deps.create).toHaveBeenCalledWith(UID, 'Alex');
    expect(t.last()).toEqual({ status: 'loading' });
  });

  test('an empty cache does not check invites', () => {
    const t = setup({ email: EMAIL });
    t.snapshot({ calendars: [], fromServer: false });
    expect(t.deps.findInvites).not.toHaveBeenCalled();
  });

  test('an existing calendar opens without checking invites', () => {
    const t = setup({ email: EMAIL });
    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    expect(t.deps.findInvites).not.toHaveBeenCalled();
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
  });

  test('with a pending invite, waits for the user and creates nothing', async () => {
    const invite = anInvite();
    const t = setup({ email: EMAIL, invites: [invite] });
    t.snapshot({ calendars: [], fromServer: true });
    await flush();
    expect(t.last()).toMatchObject({ status: 'invited', invites: [invite] });
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.last().status).toBe('invited');
    expect(t.deps.findInvites).toHaveBeenCalledTimes(1);
    expect(t.deps.create).not.toHaveBeenCalled();
  });

  test('starting their own calendar instead creates it', async () => {
    const t = setup({ email: EMAIL, invites: [anInvite()] });
    t.snapshot({ calendars: [], fromServer: true });
    await flush();
    const invited = t.last();
    if (invited.status !== 'invited') throw new Error('not invited');
    invited.startOwnCalendar();
    expect(t.deps.create).toHaveBeenCalledWith(UID, 'Alex');
    expect(t.last()).toEqual({ status: 'loading' });
    t.snapshot({ calendars: [entry(UID)], fromServer: true });
    expect(t.last()).toEqual({ status: 'ready', calendarId: UID });
  });

  test('accepting joins with the current name, and the joined calendar opens when the server has it', async () => {
    const invite = anInvite('partner');
    const t = setup({ email: EMAIL, invites: [invite] });
    t.snapshot({ calendars: [], fromServer: true });
    await flush();
    const invited = t.last();
    if (invited.status !== 'invited') throw new Error('not invited');
    t.setName('Alex Chen');
    await invited.accept(invite);
    expect(t.deps.ensureVerifiedEmail).toHaveBeenCalled();
    expect(t.deps.accept).toHaveBeenCalledWith(UID, 'Alex Chen', invite);
    t.snapshot({ calendars: [entry('partner')], fromServer: true });
    expect(t.last()).toEqual({ status: 'ready', calendarId: 'partner' });
    expect(t.deps.create).not.toHaveBeenCalled();
  });

  test('accepting with an unverified email rejects and joins nothing', async () => {
    const invite = anInvite();
    const t = setup({ email: EMAIL, invites: [invite], verified: false });
    t.snapshot({ calendars: [], fromServer: true });
    await flush();
    const invited = t.last();
    if (invited.status !== 'invited') throw new Error('not invited');
    await expect(invited.accept(invite)).rejects.toBeInstanceOf(EmailNotVerifiedError);
    expect(t.deps.accept).not.toHaveBeenCalled();
    expect(t.last().status).toBe('invited');
  });

  test('an invite found by its code is accepted without a verified email', async () => {
    const t = setup({ email: EMAIL, invites: [anInvite()], verified: false });
    t.snapshot({ calendars: [], fromServer: true });
    await flush();
    const invited = t.last();
    if (invited.status !== 'invited') throw new Error('not invited');
    const byCode = { ...anInvite(), code: 'K7mQ29xRTb' };
    await invited.accept(byCode);
    expect(t.deps.accept).toHaveBeenCalledWith(UID, expect.any(String), byCode);
  });

  test('a failed invite check shows an error, and retry checks again', async () => {
    const t = setup({ email: EMAIL, invites: new Error('unavailable') });
    t.snapshot({ calendars: [], fromServer: true });
    await flush();
    const error = t.last();
    expect(error.status).toBe('error');
    expect(t.deps.create).not.toHaveBeenCalled();
    if (error.status === 'error') error.retry();
    t.snapshot({ calendars: [], fromServer: true });
    expect(t.deps.findInvites).toHaveBeenCalledTimes(2);
  });

  test('an invite check that ends after stop is ignored', async () => {
    const t = setup({ email: EMAIL, invites: [anInvite()] });
    t.snapshot({ calendars: [], fromServer: true });
    t.stop();
    const count = t.states.length;
    await flush();
    expect(t.states).toHaveLength(count);
  });
});

// Accept and start-own-calendar come from the same prompt, so only one choice may be in flight, and
// a failed accept lets the user choose again from the current invites.
describe('watchMyCalendar invite choices', () => {
  async function invitedSetup(options: SetupOptions = {}) {
    const t = setup({ email: EMAIL, invites: [anInvite('partner'), anInvite('friend')], ...options });
    t.snapshot({ calendars: [], fromServer: true });
    await flush();
    const state = t.last();
    if (state.status !== 'invited') throw new Error('not invited');
    return { ...t, invited: state };
  }

  test('starting their own calendar while an accept is in flight does nothing', async () => {
    const t = await invitedSetup();
    let verify!: (v: boolean) => void;
    (t.deps.ensureVerifiedEmail as jest.Mock).mockReturnValueOnce(new Promise<boolean>((r) => (verify = r)));
    const accepting = t.invited.accept(t.invited.invites[0]);
    t.invited.startOwnCalendar();
    verify(true);
    await accepting;
    expect(t.deps.create).not.toHaveBeenCalled();
    expect(t.deps.accept).toHaveBeenCalledTimes(1);
  });

  test('a second accept while one is in flight is rejected', async () => {
    const t = await invitedSetup();
    const first = t.invited.accept(t.invited.invites[0]);
    await expect(t.invited.accept(t.invited.invites[1])).rejects.toBeInstanceOf(ChoiceInProgressError);
    await first;
    expect(t.deps.accept).toHaveBeenCalledTimes(1);
  });

  test('after starting their own calendar, accept is rejected', async () => {
    const t = await invitedSetup();
    t.invited.startOwnCalendar();
    await expect(t.invited.accept(t.invited.invites[0])).rejects.toBeInstanceOf(ChoiceInProgressError);
    expect(t.deps.accept).not.toHaveBeenCalled();
  });

  test('a rejected accept refreshes the invites and lets the user choose again', async () => {
    const t = await invitedSetup();
    const resent: InviteEntry = { ...anInvite('partner'), role: Role.Viewer };
    (t.deps.accept as jest.Mock).mockRejectedValueOnce(new Error('permission-denied'));
    (t.deps.findInvites as jest.Mock).mockResolvedValueOnce([resent]);
    await expect(t.invited.accept(t.invited.invites[0])).rejects.toThrow('permission-denied');
    await flush();
    expect(t.deps.findInvites).toHaveBeenCalledTimes(2);
    const again = t.last();
    if (again.status !== 'invited') throw new Error('not invited');
    expect(again.invites).toEqual([resent]);
    await again.accept(resent);
    expect(t.deps.accept).toHaveBeenLastCalledWith(UID, 'Alex', resent);
  });

  test('an unverified email lets the user choose again, including their own calendar', async () => {
    const t = await invitedSetup({ verified: false });
    await expect(t.invited.accept(t.invited.invites[0])).rejects.toBeInstanceOf(EmailNotVerifiedError);
    await flush();
    const again = t.last();
    if (again.status !== 'invited') throw new Error('not invited');
    again.startOwnCalendar();
    expect(t.deps.create).toHaveBeenCalledTimes(1);
  });

  test('if refreshing fails after a rejected accept, the old invites stay and can be chosen again', async () => {
    const t = await invitedSetup();
    (t.deps.accept as jest.Mock).mockRejectedValueOnce(new Error('permission-denied'));
    (t.deps.findInvites as jest.Mock).mockRejectedValueOnce(new Error('unavailable'));
    await expect(t.invited.accept(t.invited.invites[0])).rejects.toThrow('permission-denied');
    await flush();
    const again = t.last();
    if (again.status !== 'invited') throw new Error('not invited');
    expect(again.invites).toHaveLength(2);
    again.startOwnCalendar();
    expect(t.deps.create).toHaveBeenCalledTimes(1);
  });
});

describe('watchMyCalendar after leaving or being removed', () => {
  // Joins 'partner' through an invite at first sign-in, then the shared calendar opens.
  async function joined() {
    const s = setup({ email: EMAIL, invites: [anInvite()] });
    s.snapshot({ calendars: [], fromServer: true });
    await flush();
    const invited = s.last();
    if (invited.status !== 'invited') throw new Error('not invited');
    await invited.accept(invited.invites[0]);
    s.snapshot({ calendars: [entry('partner')], fromServer: true });
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'partner' });
    (s.deps.findInvites as jest.Mock).mockResolvedValue([]);
    return s;
  }

  test('when the server no longer lists the open calendar, checks invites again and creates their own', async () => {
    const s = await joined();
    s.snapshot({ calendars: [], fromServer: true });
    await flush();
    expect(s.deps.findInvites).toHaveBeenCalledTimes(2);
    expect(s.creates).toHaveLength(1);
    expect(s.last()).toEqual({ status: 'loading' });
  });

  test('a cached empty list first, then the server confirming it, still starts over', async () => {
    const s = await joined();
    s.snapshot({ calendars: [], fromServer: false });
    s.snapshot({ calendars: [], fromServer: true });
    await flush();
    expect(s.deps.findInvites).toHaveBeenCalledTimes(2);
    expect(s.creates).toHaveLength(1);
  });

  test('after leaving, a new invite waiting for them can be accepted', async () => {
    const s = await joined();
    (s.deps.findInvites as jest.Mock).mockResolvedValue([anInvite('friend')]);
    s.snapshot({ calendars: [], fromServer: true });
    await flush();
    const again = s.last();
    if (again.status !== 'invited') throw new Error('not invited');
    await again.accept(again.invites[0]);
    expect(s.deps.accept).toHaveBeenLastCalledWith(UID, 'Alex', anInvite('friend'));
  });

  test('a cached list without the open calendar changes nothing until the server confirms', async () => {
    const s = await joined();
    s.snapshot({ calendars: [], fromServer: false });
    await flush();
    expect(s.deps.findInvites).toHaveBeenCalledTimes(1);
    expect(s.creates).toHaveLength(0);
    expect(s.deps.gone).not.toHaveBeenCalled();
  });

  test('reports the open calendar gone once, when the server confirms it', async () => {
    const s = await joined();
    s.snapshot({ calendars: [], fromServer: false });
    expect(s.deps.gone).not.toHaveBeenCalled();
    s.snapshot({ calendars: [], fromServer: true });
    s.snapshot({ calendars: [], fromServer: true });
    expect(s.deps.gone).toHaveBeenCalledTimes(1);
    expect(s.deps.gone).toHaveBeenCalledWith(UID, 'partner');
  });

  test('a calendar opened from a stale cache and then missing on the server is gone, as after a restart', () => {
    const s = setup();
    s.snapshot({ calendars: [entry('partner')], fromServer: false });
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'partner' });
    s.snapshot({ calendars: [], fromServer: true });
    expect(s.deps.gone).toHaveBeenCalledWith(UID, 'partner');
  });

  test('gone even when another calendar opens in its place', () => {
    const s = setup();
    s.snapshot({ calendars: [entry('partner', 2), entry('own', 1)], fromServer: true });
    s.snapshot({ calendars: [entry('own', 1)], fromServer: true });
    expect(s.deps.gone).toHaveBeenCalledWith(UID, 'partner');
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'own' });
  });

  test('their own calendar closed to join another is not gone', () => {
    const s = setup();
    s.snapshot({ calendars: [entry('own', 1)], fromServer: true });
    s.snapshot({ calendars: [{ ...entry('own', 1), closed: true }, entry('partner', 2)], fromServer: true });
    expect(s.deps.gone).not.toHaveBeenCalled();
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'partner' });
  });

  test('nothing is gone after stop', async () => {
    const s = await joined();
    s.stop();
    s.snapshot({ calendars: [], fromServer: true });
    expect(s.deps.gone).not.toHaveBeenCalled();
  });
});

describe('watchMyCalendar when removed', () => {
  test('stays on the removed calendar, online or offline, and ignores other calendars', () => {
    const s = setup({ removal: true });
    s.snapshot({ calendars: [entry('partner', 2), entry('own', 1)], fromServer: true });
    s.snapshot({ calendars: [entry('own', 1)], fromServer: true });
    expect(s.last()).toMatchObject({ status: 'removed', calendarId: 'partner' });
    s.snapshot({ calendars: [], fromServer: false });
    s.snapshot({ calendars: [entry('own', 1)], fromServer: true });
    expect(s.last()).toMatchObject({ status: 'removed', calendarId: 'partner' });
    expect(s.deps.findInvites).not.toHaveBeenCalled();
    expect(s.creates).toHaveLength(0);
  });

  test('after a restart with nothing in the cache, the remembered calendar missing on the server is a removal', () => {
    // The calendar document was dropped from the cache; its meals may still be on the phone.
    const s = setup({ remembered: 'partner', removal: true });
    s.snapshot({ calendars: [], fromServer: false });
    expect(s.deps.gone).not.toHaveBeenCalled();
    s.snapshot({ calendars: [], fromServer: true });
    expect(s.deps.gone).toHaveBeenCalledWith(UID, 'partner');
    expect(s.last()).toMatchObject({ status: 'removed', calendarId: 'partner' });
    expect(s.creates).toHaveLength(0);
  });

  test('starts in the removed state after a restart, before the server answers', () => {
    const again = setup({ removal: true });
    again.stop();
    again.phone.frozen = 'partner';
    // A new watch, as after a restart, reads frozenOn at once.
    const states: CalendarState[] = [];
    const stop = watchMyCalendar(again.deps, { uid: UID, email: null }, () => 'Alex', (st) => states.push(st));
    expect(states[0]).toMatchObject({ status: 'removed', calendarId: 'partner' });
    stop();
  });

  test('moving on continues as on a first sign-in', async () => {
    const s = setup({ removal: true, email: EMAIL, invites: [] });
    s.snapshot({ calendars: [entry('partner')], fromServer: true });
    s.snapshot({ calendars: [], fromServer: true });
    const removed = s.last();
    if (removed.status !== 'removed') throw new Error('not removed');
    removed.moveOn();
    expect(s.deps.moveOn).toHaveBeenCalledWith(UID, 'partner');
    expect(s.last()).toEqual({ status: 'loading' });
    s.snapshot({ calendars: [], fromServer: true });
    await flush();
    expect(s.deps.findInvites).toHaveBeenCalledTimes(1);
    expect(s.creates).toHaveLength(1);
  });

  test('joined again: the calendar opens as usual once the record is gone', () => {
    const s = setup({ removal: true });
    s.snapshot({ calendars: [entry('partner')], fromServer: true });
    s.snapshot({ calendars: [], fromServer: true });
    s.phone.frozen = null; // the data layer drops the record when the server lists it again
    s.snapshot({ calendars: [entry('partner')], fromServer: true });
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'partner' });
  });

  test('only a calendar the server confirms is remembered as open', () => {
    const s = setup();
    s.snapshot({ calendars: [entry('partner')], fromServer: false });
    expect(s.deps.rememberOpen).not.toHaveBeenCalled();
    s.snapshot({ calendars: [entry('partner')], fromServer: true });
    expect(s.deps.rememberOpen).toHaveBeenCalledWith(UID, 'partner');
  });
});

describe('closed calendars', () => {
  test('a closed calendar is never picked', () => {
    expect(
      pickCalendar([
        { id: 'own', joinedAt: 5, pendingWrite: false, closed: true },
        { id: 'joined', joinedAt: 1, pendingWrite: false },
      ])?.id,
    ).toBe('joined');
    expect(pickCalendar([{ id: 'own', joinedAt: 5, pendingWrite: false, closed: true }])).toBeNull();
  });
});

describe('watchMyCalendar while switching to an invited calendar', () => {
  // PR #26 review: the switch shows on this phone first, so the list can lose the open calendar
  // before the server answers. That is not "no calendar".
  function openOn(calendarId: string) {
    const switches = createSwitchTracker();
    const s = setup({ email: EMAIL, switches });
    s.snapshot({ calendars: [entry(calendarId)], fromServer: true });
    expect(s.last()).toEqual({ status: 'ready', calendarId });
    return { ...s, switches };
  }

  test('keeps the open calendar while the switch is on its way, and again when the server refuses', async () => {
    const s = openOn('family');
    let refuse: (e: unknown) => void = () => {};
    const switching = s.switches.track(new Promise<void>((_resolve, reject) => (refuse = reject)));
    s.snapshot({ calendars: [], fromServer: true });
    await flush();
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'family' });
    expect(s.deps.findInvites).not.toHaveBeenCalled();
    expect(s.creates).toHaveLength(0);

    // Refused: the local write is rolled back and the calendar is listed again.
    s.snapshot({ calendars: [entry('family')], fromServer: true });
    refuse(new Error('permission-denied'));
    await switching.catch(() => {});
    await flush();
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'family' });
    expect(s.creates).toHaveLength(0);
  });

  test('opens the new calendar once the server has it', async () => {
    const s = openOn('family');
    let done: () => void = () => {};
    const switching = s.switches.track(new Promise<void>((resolve) => (done = resolve)));
    s.snapshot({ calendars: [], fromServer: true });
    s.snapshot({ calendars: [entry('partner', 2)], fromServer: true });
    done();
    await switching;
    expect(s.last()).toEqual({ status: 'ready', calendarId: 'partner' });
    expect(s.creates).toHaveLength(0);
  });

  test('once the switch has settled, an empty list from the server starts over as before', async () => {
    const s = openOn('family');
    await s.switches.track(Promise.resolve());
    s.snapshot({ calendars: [], fromServer: true });
    await flush();
    expect(s.deps.findInvites).toHaveBeenCalledTimes(1);
  });
});
