import { t } from '../i18n';

type SyncState = { upToDate: boolean; lastSyncedAt: Date | null };

const pad = (n: number) => String(n).padStart(2, '0');

// One quiet line for "Who's at the table": meals and lists together (ADR-0009). Both up to date is
// "up to date"; otherwise the earlier of the two last sync times, or "not synced yet".
export function syncText(meals: SyncState, trips: SyncState, now = new Date()): string {
  if (meals.upToDate && trips.upToDate) return t('syncedNow');
  if (!meals.lastSyncedAt || !trips.lastSyncedAt) return t('neverSynced');
  const at = meals.lastSyncedAt < trips.lastSyncedAt ? meals.lastSyncedAt : trips.lastSyncedAt;
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  const sameDay = at.toDateString() === now.toDateString();
  return t('lastSynced', { time: sameDay ? time : `${at.getMonth() + 1}/${at.getDate()} ${time}` });
}
