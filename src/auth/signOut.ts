import type { AuthUser, SubscribeToAuth } from './useAuthUser';

export type ClearCacheDeps = {
  terminate: () => Promise<void>;
  clearPersistence: () => Promise<void>;
  // Forgets which calendars were downloaded on this phone (src/data/downloaded.ts).
  clearDownloaded: () => void;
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
 * first when hasUnsyncedChanges() is true. The "downloaded" flags go with the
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
  // First and on its own, so a failure here never keeps the Firestore cache from being cleared.
  try {
    deps.clearDownloaded();
  } catch (error) {
    deps.reportError(error);
  }
  try {
    // clearPersistence fails while the instance runs; terminate stops it and its listeners.
    await deps.terminate();
    await deps.clearPersistence();
  } catch (error) {
    // Do not trap the user on a blank screen over a cache error; the next
    // signed-out state (at the latest, the next launch) tries again.
    deps.reportError(error);
  }
}
