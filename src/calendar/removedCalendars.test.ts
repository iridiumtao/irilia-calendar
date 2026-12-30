import {
  createRemovedCalendarsStore,
  parseRemovedCalendars,
  unseenRemoval,
  type RemovedCalendar,
  type RemovedCalendarsFile,
} from './removedCalendars';

const LEO = { uid: 'leo', name: 'Leo', joinedAt: 1 };

function fakeFile(initial: RemovedCalendar[] = []) {
  let saved = initial;
  const file: RemovedCalendarsFile & { saves: number } = {
    saves: 0,
    read: () => saved,
    save: (removed) => {
      file.saves++;
      saved = removed;
    },
  };
  return file;
}

const store = (file = fakeFile()) => createRemovedCalendarsStore(file, { now: () => 42, reportError: () => {} });

describe('removed calendars store', () => {
  test('a removal is kept unseen with the members, and saved', () => {
    const file = fakeFile();
    const s = store(file);
    s.noteMembers('partner', [LEO]);
    s.record('partner');
    expect(s.list()).toEqual([{ calendarId: 'partner', removedAt: 42, seen: false, members: [LEO] }]);
    expect(file.read()).toEqual(s.list());
    expect(s.isRemoved('partner')).toBe(true);
  });

  test('shown once: markSeen keeps the record, seen, for a new reader as after a restart', () => {
    const file = fakeFile();
    store(file).record('partner');
    const afterRestart = store(file);
    expect(unseenRemoval(afterRestart.list())?.calendarId).toBe('partner');
    afterRestart.markSeen('partner');
    expect(unseenRemoval(store(file).list())).toBeNull();
    expect(store(file).isRemoved('partner')).toBe(true);
  });

  test('finding the same removal again does not show it again', () => {
    const file = fakeFile();
    const s = store(file);
    s.noteMembers('partner', [LEO]);
    s.record('partner');
    s.markSeen('partner');
    s.noteMembers('partner', []);
    s.record('partner');
    expect(s.list()).toEqual([{ calendarId: 'partner', removedAt: 42, seen: true, members: [LEO] }]);
  });

  test('a leave noted on this phone is taken once', () => {
    const s = store();
    s.noteLeaving('partner');
    expect(s.takeLeaving('partner')).toBe(true);
    expect(s.takeLeaving('partner')).toBe(false);
  });

  test('listed by the server again: the removal and any leave that did not happen are forgotten', () => {
    const s = store();
    s.record('partner');
    s.noteLeaving('friend');
    s.stillMember(['partner', 'friend']);
    expect(s.list()).toEqual([]);
    expect(s.takeLeaving('friend')).toBe(false);
  });

  test('subscribers hear each change', () => {
    const s = store();
    const heard: RemovedCalendar[][] = [];
    const stop = s.subscribe((r) => heard.push(r));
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

  test('a damaged file keeps only well-formed records', () => {
    expect(
      parseRemovedCalendars([
        { calendarId: 'a', removedAt: 1, seen: true, members: [{ uid: 'leo', name: 'Leo' }, { uid: 1 }] },
        { calendarId: 'b' },
        null,
      ]),
    ).toEqual([{ calendarId: 'a', removedAt: 1, seen: true, members: [{ uid: 'leo', name: 'Leo', joinedAt: null }] }]);
    expect(parseRemovedCalendars({})).toEqual([]);
  });
});
