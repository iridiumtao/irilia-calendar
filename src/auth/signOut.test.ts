import { clearCacheOnSignOut, hasUnsyncedChanges } from './signOut';
import type { AuthUser, SubscribeToAuth } from './useAuthUser';

describe('hasUnsyncedChanges', () => {
  it('is false when pending writes settle before the timeout', async () => {
    await expect(hasUnsyncedChanges(() => Promise.resolve(), 50)).resolves.toBe(false);
  });

  it('is true when pending writes do not settle before the timeout', async () => {
    await expect(hasUnsyncedChanges(() => new Promise(() => {}), 10)).resolves.toBe(true);
  });

  it('is true when waiting for pending writes fails', async () => {
    await expect(hasUnsyncedChanges(() => Promise.reject(new Error('x')), 50)).resolves.toBe(true);
  });
});

describe('clearCacheOnSignOut', () => {
  const user: AuthUser = { uid: 'u1', email: 'a@b.co', displayName: 'A', emailVerified: true, isGuest: false };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  const setup = (
    overrides: {
      terminate?: () => Promise<void>;
      clearPersistence?: () => Promise<void>;
      clearSyncTimes?: () => void;
    } = {},
  ) => {
    const calls: string[] = [];
    let emit: (user: AuthUser | null) => void = () => {};
    const unsubscribe = jest.fn();
    const subscribe: SubscribeToAuth = (listener) => {
      emit = listener;
      return unsubscribe;
    };
    const deps = {
      terminate: overrides.terminate ?? jest.fn(async () => void calls.push('terminate')),
      clearPersistence: overrides.clearPersistence ?? jest.fn(async () => void calls.push('clearPersistence')),
      clearSyncTimes: overrides.clearSyncTimes ?? jest.fn(() => void calls.push('clearSyncTimes')),
      reportError: jest.fn(),
    };
    const received: (AuthUser | null)[] = [];
    const stop = clearCacheOnSignOut(
      subscribe,
      deps,
    )((u) => {
      calls.push(u ? `user:${u.uid}` : 'signedOut');
      received.push(u);
    });
    return { emit: (u: AuthUser | null) => emit(u), calls, deps, received, stop, unsubscribe };
  };

  it('passes a signed-in user through without touching the cache', () => {
    const { emit, calls } = setup();
    emit(user);
    expect(calls).toEqual(['user:u1']);
  });

  it('terminates Firestore, then forgets sync times and clears the cache, before reporting signed out', async () => {
    const { emit, calls } = setup();
    emit(null);
    await flush();
    expect(calls).toEqual(['terminate', 'clearSyncTimes', 'clearPersistence', 'signedOut']);
  });

  it('a snapshot that arrives while signing out leaves no sync time behind', async () => {
    // A listener still running saves a sync time until terminate stops it.
    const stored = new Set<string>();
    const { emit } = setup({
      terminate: async () => {
        stored.add('meals');
      },
      clearSyncTimes: () => stored.clear(),
    });
    stored.add('trips');
    emit(null);
    await flush();
    expect([...stored]).toEqual([]);
  });

  it('still clears the Firestore cache when forgetting sync times fails', async () => {
    const failure = new Error('delete failed');
    const { emit, calls, deps } = setup({
      clearSyncTimes: () => {
        throw failure;
      },
    });
    emit(null);
    await flush();
    expect(calls).toEqual(['terminate', 'clearPersistence', 'signedOut']);
    expect(deps.reportError).toHaveBeenCalledWith(failure);
  });

  it('still forgets sync times when terminating fails', async () => {
    const failure = new Error('terminate failed');
    const { emit, calls, deps, received } = setup({ terminate: () => Promise.reject(failure) });
    emit(null);
    await flush();
    expect(calls).toEqual(['clearSyncTimes', 'signedOut']);
    expect(deps.reportError).toHaveBeenCalledWith(failure);
    expect(received).toEqual([null]);
  });

  it('still reports signed out and reports the error when clearing fails', async () => {
    const failure = new Error('clear failed');
    const { emit, received, deps } = setup({ clearPersistence: () => Promise.reject(failure) });
    emit(null);
    await flush();
    expect(received).toEqual([null]);
    expect(deps.reportError).toHaveBeenCalledWith(failure);
  });

  it('drops a stale signed-out result when a user signs in while clearing', async () => {
    const { emit, received } = setup();
    emit(null);
    emit(user);
    await flush();
    expect(received).toEqual([user]);
  });

  it('emits nothing after unsubscribing', async () => {
    const { emit, received, stop, unsubscribe } = setup();
    emit(null);
    stop();
    await flush();
    expect(received).toEqual([]);
    expect(unsubscribe).toHaveBeenCalled();
  });
});
