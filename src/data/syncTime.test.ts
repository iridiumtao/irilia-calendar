import { clearSyncTimes, syncTimeFile } from './syncTime';

// expo-file-system runs on the in-memory mock that jest-expo provides, which keeps files between
// calls like the phone's disk does between app launches.
describe('syncTimeFile', () => {
  afterEach(() => {
    clearSyncTimes('[DEFAULT]');
    clearSyncTimes('emulator');
  });

  const key = { appName: '[DEFAULT]', uid: 'u1', calendarId: 'cal1', kind: 'meals' } as const;
  const t1 = new Date('2027-01-12T08:30:00.000Z');
  const t2 = new Date('2027-01-12T09:45:00.000Z');

  it('is null before anything was saved', () => {
    expect(syncTimeFile(key).read()).toBeNull();
  });

  it('keeps the latest saved time, for a new reader as after an app restart', () => {
    syncTimeFile(key).save(t1);
    syncTimeFile(key).save(t2);
    expect(syncTimeFile(key).read()).toEqual(t2);
  });

  it('is kept apart per Firebase app, user, calendar and list kind', () => {
    syncTimeFile(key).save(t1);
    expect(syncTimeFile({ ...key, appName: 'emulator' }).read()).toBeNull();
    expect(syncTimeFile({ ...key, uid: 'u2' }).read()).toBeNull();
    expect(syncTimeFile({ ...key, calendarId: 'cal2' }).read()).toBeNull();
    expect(syncTimeFile({ ...key, kind: 'trips' }).read()).toBeNull();
  });

  it('ids with path characters stay inside one file', () => {
    const odd = { appName: 'a.b', uid: '../u', calendarId: 'a/b', kind: 'meals' } as const;
    syncTimeFile(odd).save(t1);
    expect(syncTimeFile(odd).read()).toEqual(t1);
    expect(syncTimeFile({ ...odd, calendarId: 'a' }).read()).toBeNull();
  });

  it('reads an unreadable file as never synced', () => {
    syncTimeFile(key).save(new Date(Number.NaN));
    expect(syncTimeFile(key).read()).toBeNull();
  });

  it('clearSyncTimes forgets one Firebase app only, and works when there is nothing', () => {
    clearSyncTimes('emulator');
    syncTimeFile(key).save(t1);
    syncTimeFile({ ...key, kind: 'trips' }).save(t1);
    syncTimeFile({ ...key, appName: 'emulator' }).save(t1);
    clearSyncTimes('emulator');
    expect(syncTimeFile(key).read()).toEqual(t1);
    expect(syncTimeFile({ ...key, appName: 'emulator' }).read()).toBeNull();
    clearSyncTimes('[DEFAULT]');
    expect(syncTimeFile(key).read()).toBeNull();
    expect(syncTimeFile({ ...key, kind: 'trips' }).read()).toBeNull();
  });
});
