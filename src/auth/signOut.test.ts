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
  const user: AuthUser = { uid: 'u1', email: 'a@b.co', displayName: 'A' };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  const setup = (
    overrides: { clearPersistence?: () => Promise<void>; clearDownloaded?: () => void } = {},
  ) => {
    const calls: string[] = [];
    let emit: (user: AuthUser | null) => void = () => {};
    const unsubscribe = jest.fn();
    const subscribe: SubscribeToAuth = (listener) => {
      emit = listener;
      return unsubscribe;
    };
    const deps = {
      terminate: jest.fn(async () => void calls.push('terminate')),
      clearPersistence:
        overrides.clearPersistence ?? jest.fn(async () => void calls.push('clearPersistence')),
      clearDownloaded: overrides.clearDownloaded ?? jest.fn(() => void calls.push('clearDownloaded')),
      reportError: jest.fn(),
    };
    const received: (AuthUser | null)[] = [];
    const stop = clearCacheOnSignOut(subscribe, deps)((u) => {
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

  it('terminates Firestore and clears the cache before reporting signed out', async () => {
    const { emit, calls } = setup();
    emit(null);
    expect(calls).toEqual(['clearDownloaded', 'terminate']);
    await flush();
    expect(calls).toEqual(['clearDownloaded', 'terminate', 'clearPersistence', 'signedOut']);
  });

  it('still clears the Firestore cache when forgetting downloaded calendars fails', async () => {
    const failure = new Error('delete failed');
    const { emit, calls, deps } = setup({
      clearDownloaded: () => {
        throw failure;
      },
    });
    emit(null);
    await flush();
    expect(calls).toEqual(['terminate', 'clearPersistence', 'signedOut']);
    expect(deps.reportError).toHaveBeenCalledWith(failure);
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
