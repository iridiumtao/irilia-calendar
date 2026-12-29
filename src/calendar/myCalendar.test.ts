import {
  pickCalendar,
  watchMyCalendar,
  type CalendarEntry,
  type CalendarsSnapshot,
  type CalendarState,
  type MyCalendarDeps,
} from './myCalendar';

const UID = 'me';

type PendingCreate = { uid: string; name: string; resolve: () => void; reject: (e: unknown) => void };

function setup(options: { server?: CalendarEntry[] | Error } = {}) {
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
  };
  const states: CalendarState[] = [];
  let name = 'Alex';
  const stop = watchMyCalendar(deps, UID, () => name, (s) => states.push(s));
  return {
    deps,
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
