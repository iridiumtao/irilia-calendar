import { act, renderHook } from '@testing-library/react-native';
import { useAuthUser, type AuthUser, type SubscribeToAuth } from './useAuthUser';

const makeSubscribe = () => {
  let emit: (user: AuthUser | null) => void = () => {};
  const unsubscribe = jest.fn();
  const subscribe: SubscribeToAuth = jest.fn((listener) => {
    emit = listener;
    return unsubscribe;
  });
  return { subscribe, unsubscribe, emit: (user: AuthUser | null) => emit(user) };
};

describe('useAuthUser', () => {
  it('is loading until Firebase reports the first auth state', async () => {
    const { subscribe } = makeSubscribe();
    const { result } = await renderHook(() => useAuthUser(subscribe));
    expect(result.current).toEqual({ status: 'loading' });
  });

  it('reports signed out', async () => {
    const { subscribe, emit } = makeSubscribe();
    const { result } = await renderHook(() => useAuthUser(subscribe));
    await act(() => emit(null));
    expect(result.current).toEqual({ status: 'signedOut' });
  });

  it('reports the signed-in user', async () => {
    const { subscribe, emit } = makeSubscribe();
    const { result } = await renderHook(() => useAuthUser(subscribe));
    const user = { uid: 'u1', email: 'a@b.co', displayName: 'Iri', emailVerified: true };
    await act(() => emit(user));
    expect(result.current).toEqual({ status: 'signedIn', user });
  });

  it('unsubscribes on unmount', async () => {
    const { subscribe, unsubscribe } = makeSubscribe();
    const { unmount } = await renderHook(() => useAuthUser(subscribe));
    await unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
