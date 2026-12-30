import type { AuthUser, SubscribeToAuth } from './useAuthUser';

export type ClearCacheDeps = {
  terminate: () => Promise<void>;
  clearPersistence: () => Promise<void>;
  // Forgets this Firebase app's last sync times on this phone (src/data/syncTime.ts), and the
  // calendars it was removed from (src/data/removedCalendars.ts), whose content was in the cache.
  clearSyncTimes: () => void;
  reportError: (error: unknown) => void;
};

/**
 * Firestore has no API that lists pending writes, so wait briefly for them:
 * if they do not settle in time (usually offline), treat them as unsynced.
 */
export async function hasUnsyncedChanges(
  waitForPendingWrites: () => Promise<void>,
  timeoutMs: number,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(true), timeoutMs);
  });
  const settled = waitForPendingWrites().then(
    () => false,
    () => true,
  );
  try {
    return await Promise.race([settled, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Wraps an auth subscription so "signed out" is reported only after the shared
 * Firestore cache is cleared, so the next account on this phone cannot read
 * this account's data (Phase 0 S3). It runs on every signed-out state, not only
 * the sign-out button: Firebase can sign a user out on its own (password changed
 * elsewhere, account disabled), and an earlier failed clear is retried on the
 * next launch. Clearing also deletes unsent writes, so the sign-out button warns
 * first when hasUnsyncedChanges() is true. The last sync times go with the
 * cache, so the next account does not read an empty calendar as "nothing planned".
 */
export function clearCacheOnSignOut(subscribe: SubscribeToAuth, deps: ClearCacheDeps): SubscribeToAuth {
  return (listener) => {
    let latest = 0;
    let active = true;

    const unsubscribe = subscribe((user: AuthUser | null) => {
      const event = ++latest;
      if (user) {
        listener(user);
        return;
      }
      clearCache(deps).then(() => {
        // A newer auth state (e.g. a quick sign-in) wins over this stale one.
        if (active && event === latest) listener(null);
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  };
}

async function clearCache(deps: ClearCacheDeps): Promise<void> {
  // Each step reports its own error, and one failing never traps the user on a blank screen: the
  // next signed-out state (at the latest, the next launch) tries again.
  try {
    // Stops every listener first, so none can save a sync time after it is cleared.
    // clearPersistence also fails while the instance runs.
    await deps.terminate();
  } catch (error) {
    deps.reportError(error);
    forgetSyncTimes(deps);
    return;
  }
  forgetSyncTimes(deps);
  try {
    await deps.clearPersistence();
  } catch (error) {
    deps.reportError(error);
  }
}

function forgetSyncTimes(deps: ClearCacheDeps): void {
  try {
    deps.clearSyncTimes();
  } catch (error) {
    deps.reportError(error);
  }
}
