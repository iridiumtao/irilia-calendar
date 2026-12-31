import { setLanguageForTests } from '../i18n';
import { syncText } from './syncText';

const now = new Date(2026, 11, 30, 18, 0);
const at = (h: number, m: number, day = 30) => new Date(2026, 11, day, h, m);

beforeEach(() => setLanguageForTests('zh-Hant'));

test('both up to date', () => {
  expect(syncText({ upToDate: true, lastSyncedAt: at(9, 0) }, { upToDate: true, lastSyncedAt: at(9, 0) }, now)).toBe('已同步');
});

test('shows the earlier time when either is behind', () => {
  expect(
    syncText({ upToDate: false, lastSyncedAt: at(14, 5) }, { upToDate: true, lastSyncedAt: at(17, 30) }, now),
  ).toBe('上次同步 14:05');
});

test('adds the date when it is not today', () => {
  expect(
    syncText({ upToDate: false, lastSyncedAt: at(8, 3, 28) }, { upToDate: false, lastSyncedAt: at(9, 0) }, now),
  ).toBe('上次同步 12/28 08:03');
});

test('never synced', () => {
  expect(syncText({ upToDate: false, lastSyncedAt: null }, { upToDate: false, lastSyncedAt: at(9, 0) }, now)).toBe(
    '還沒同步過',
  );
});
