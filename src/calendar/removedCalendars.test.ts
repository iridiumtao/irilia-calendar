import {
  createRemovedCalendarsStore,
  parseRemovedCalendarsState,
  unseenRemoval,
  type RemovedCalendar,
  type RemovedCalendarsFile,
  type RemovedCalendarsState,
} from './removedCalendars';

const LEO = { uid: 'leo', name: 'Leo', joinedAt: 1 };
const ME = { uid: 'me', name: 'Me', joinedAt: 2 };

function fakeFile(initial: RemovedCalendarsState = { lastOpen: null, removed: [] }) {
  let saved = initial;
  const file: RemovedCalendarsFile = {
    read: () => saved,
    save: (state) => {
      saved = state;
    },
  };
  return file;
}

const store = (file = fakeFile()) => createRemovedCalendarsStore(file, { now: () => 42, reportError: () => {} });

describe('removed calendars store', () => {
  test('a removal is kept unseen and frozen, with the members last listed, and saved', () => {
    const file = fakeFile();
    const s = store(file);
    s.noteMembers('partner', [LEO, ME]);
    s.record('partner');
    expect(s.list()).toEqual([
      { calendarId: 'partner', removedAt: 42, seen: false, movedOn: false, members: [LEO, ME] },
    ]);
    expect(file.read().removed).toEqual(s.list());
    expect(s.isRemoved('partner')).toBe(true);
    expect(s.frozenOn()).toBe('partner');
  });

  test('the calendar last open and its members survive a restart, and name the seats of a later removal', () => {
    const file = fakeFile();
    const before = store(file);
    before.noteMembers('partner', [LEO, ME]);
    before.rememberOpen('partner');

    const afterRestart = store(file); // nothing noted in memory this run
    expect(afterRestart.rememberedOpen()).toBe('partner');
    afterRestart.record('partner');
    expect(afterRestart.list()[0].members).toEqual([LEO, ME]);
    expect(afterRestart.rememberedOpen()).toBeNull();
  });

  test('members of the remembered calendar are kept up to date on the phone', () => {
    const file = fakeFile();
    const s = store(file);
    s.rememberOpen('partner');
    s.noteMembers('partner', [LEO]);
    s.noteMembers('other', [ME]);
    expect(file.read().lastOpen).toEqual({ calendarId: 'partner', members: [LEO] });
  });

  test('shown once: markSeen keeps the record, seen, for a new reader as after a restart', () => {
    const file = fakeFile();
    store(file).record('partner');
    const afterRestart = store(file);
    expect(unseenRemoval(afterRestart.list())?.calendarId).toBe('partner');
    afterRestart.markSeen('partner');
    expect(unseenRemoval(store(file).list())).toBeNull();
    expect(store(file).isRemoved('partner')).toBe(true);
    expect(store(file).frozenOn()).toBe('partner'); // seen is not moving on
  });

  test('moving on ends the freeze for good and counts as seen; the record stays', () => {
    const file = fakeFile();
    const s = store(file);
    s.record('partner');
    s.moveOn('partner');
    expect(store(file).frozenOn()).toBeNull();
    expect(store(file).list()).toMatchObject([{ calendarId: 'partner', seen: true, movedOn: true }]);
  });

  test('finding the same removal again changes nothing', () => {
    const s = store();
    s.noteMembers('partner', [LEO]);
    s.record('partner');
    s.moveOn('partner');
    s.noteMembers('partner', []);
    s.record('partner');
    expect(s.list()).toEqual([{ calendarId: 'partner', removedAt: 42, seen: true, movedOn: true, members: [LEO] }]);
    expect(s.frozenOn()).toBeNull();
  });

  test('a leave noted on this phone is taken once, and the calendar is no longer remembered as open', () => {
    const file = fakeFile();
    const s = store(file);
    s.rememberOpen('partner');
    s.noteLeaving('partner');
    expect(store(file).rememberedOpen()).toBeNull(); // a restart before the server confirms finds nothing gone
    expect(s.takeLeaving('partner')).toBe(true);
    expect(s.takeLeaving('partner')).toBe(false);
  });

  test('listed by the server again: the removal is forgotten, but a leave just noted is kept', () => {
    const s = store();
    s.record('partner');
    s.noteLeaving('friend');
    s.stillMember(['partner', 'friend']); // e.g. a snapshot sent before the leave reached the cache
    expect(s.list()).toEqual([]);
    expect(s.frozenOn()).toBeNull();
    expect(s.takeLeaving('friend')).toBe(true);
  });

  test('subscribers hear changes to the removals', () => {
    const s = store();
    const heard: RemovedCalendar[][] = [];
    const stop = s.subscribe((r) => heard.push(r));
    s.rememberOpen('partner'); // not a removal change
    s.record('partner');
    s.markSeen('partner');
    stop();
    s.stillMember(['partner']);
    expect(heard.map((r) => r.map((c) => c.seen))).toEqual([[false], [true]]);
  });

  test('a file that cannot be read or saved does not break it', () => {
    const s = createRemovedCalendarsStore(
      {
        read: () => {
          throw new Error('read');
        },
        save: () => {
          throw new Error('save');
        },
      },
      { reportError: () => {} },
    );
    expect(s.list()).toEqual([]);
    s.record('partner');
    expect(s.isRemoved('partner')).toBe(true);
  });

  test('a damaged file keeps only well-formed parts', () => {
    expect(
      parseRemovedCalendarsState({
        lastOpen: { calendarId: 'a', members: [{ uid: 'leo', name: 'Leo' }, { uid: 1 }] },
        removed: [{ calendarId: 'a', removedAt: 1, seen: true }, { calendarId: 'b' }, null],
      }),
    ).toEqual({
      lastOpen: { calendarId: 'a', members: [{ uid: 'leo', name: 'Leo', joinedAt: null }] },
      removed: [{ calendarId: 'a', removedAt: 1, seen: true, movedOn: false, members: [] }],
    });
    expect(parseRemovedCalendarsState([])).toEqual({ lastOpen: null, removed: [] });
  });
});
