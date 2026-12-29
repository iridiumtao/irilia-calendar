// Works out what the sync-status bar shows from a listener's snapshots: whether the list is up to
// date now, and when it last was (ADR-0001 S4.2). Pure apart from the read and save it is given.

export const SAVE_INTERVAL_MS = 60_000;

export type SyncState = { upToDate: boolean; lastSyncedAt: Date | null };
type Metadata = { fromCache: boolean; hasPendingWrites: boolean };

type Deps = {
  read: () => Date | null;
  save: (date: Date) => void;
  now?: () => number;
  reportError?: (error: unknown) => void;
};

// While up to date the time follows every snapshot but is saved at most once a minute, so killing
// the app then loses at most a minute. The snapshot that ends an up-to-date stretch (offline, or a
// change not yet confirmed) saves at once. No timers: saves happen only inside snapshots, so once
// Firestore is terminated nothing writes again (see src/auth/signOut.ts).
export function createSyncTracker({ read, save, now = Date.now, reportError = warn }: Deps) {
  let lastSyncedAt = safeRead(read, reportError);
  let upToDate = false;
  let lastSavedMs: number | null = null;

  const persist = (ms: number) => {
    lastSavedMs = ms;
    try {
      save(new Date(ms));
    } catch (error) {
      // Only the remembered time is lost; this run keeps it.
      reportError(error);
    }
  };

  return {
    state: (): SyncState => ({ upToDate, lastSyncedAt }),
    update: ({ fromCache, hasPendingWrites }: Metadata): SyncState => {
      const ms = now();
      const nowUpToDate = !fromCache && !hasPendingWrites;
      if (nowUpToDate) {
        lastSyncedAt = new Date(ms);
        if (lastSavedMs === null || ms - lastSavedMs >= SAVE_INTERVAL_MS) persist(ms);
      } else if (upToDate) {
        lastSyncedAt = new Date(ms);
        persist(ms);
      }
      upToDate = nowUpToDate;
      return { upToDate, lastSyncedAt };
    },
  };
}

function safeRead(read: () => Date | null, reportError: (error: unknown) => void): Date | null {
  try {
    return read();
  } catch (error) {
    reportError(error);
    return null;
  }
}

function warn(error: unknown) {
  console.warn('Saving or reading the last sync time failed', error);
}
