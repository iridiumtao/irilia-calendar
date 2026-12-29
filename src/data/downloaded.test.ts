import { clearDownloaded, downloadedFlag } from './downloaded';

// expo-file-system runs on the in-memory mock that jest-expo provides, which keeps files between
// calls like the phone's disk does between app launches.
describe('downloadedFlag', () => {
  afterEach(() => clearDownloaded());

  const key = { uid: 'u1', calendarId: 'cal1', kind: 'meals' } as const;

  it('is false before anything was downloaded', () => {
    expect(downloadedFlag(key).get()).toBe(false);
  });

  it('stays true once set, for a new reader as after an app restart', () => {
    downloadedFlag(key).set();
    expect(downloadedFlag(key).get()).toBe(true);
  });

  it('is kept apart per user, calendar and list kind', () => {
    downloadedFlag(key).set();
    expect(downloadedFlag({ ...key, uid: 'u2' }).get()).toBe(false);
    expect(downloadedFlag({ ...key, calendarId: 'cal2' }).get()).toBe(false);
    expect(downloadedFlag({ ...key, kind: 'trips' }).get()).toBe(false);
  });

  it('setting twice is harmless', () => {
    downloadedFlag(key).set();
    downloadedFlag(key).set();
    expect(downloadedFlag(key).get()).toBe(true);
  });

  it('ids with path characters stay inside one flag', () => {
    const odd = { uid: '../u', calendarId: 'a/b', kind: 'meals' } as const;
    downloadedFlag(odd).set();
    expect(downloadedFlag(odd).get()).toBe(true);
    expect(downloadedFlag({ ...odd, calendarId: 'a' }).get()).toBe(false);
  });

  it('clearDownloaded forgets every flag, and works when there is none', () => {
    clearDownloaded();
    downloadedFlag(key).set();
    downloadedFlag({ ...key, kind: 'trips' }).set();
    clearDownloaded();
    expect(downloadedFlag(key).get()).toBe(false);
    expect(downloadedFlag({ ...key, kind: 'trips' }).get()).toBe(false);
  });
});
