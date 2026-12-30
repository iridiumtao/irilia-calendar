import { act, renderHook } from '@testing-library/react-native';

import type { CalendarsSnapshot, MyCalendarDeps } from './myCalendar';
import { DEFAULT_MEMBER_NAME } from './myCalendar';
import { useMyCalendar } from './useMyCalendar';

type User = { uid: string; displayName: string | null; email?: string | null };

function fakeDeps() {
  const listeners: Record<string, (s: CalendarsSnapshot) => void> = {};
  const unsubscribes: Record<string, jest.Mock> = {};
  const deps: MyCalendarDeps = {
    listen: jest.fn((uid, onSnapshot) => {
      listeners[uid] = onSnapshot;
      unsubscribes[uid] = jest.fn();
      return unsubscribes[uid];
    }),
    create: jest.fn(() => new Promise<void>(() => {})),
    findOnServer: jest.fn(async () => []),
    findInvites: jest.fn(async () => []),
    accept: jest.fn(async () => {}),
    ensureVerifiedEmail: jest.fn(async () => true),
    reopen: jest.fn(async () => {}),
  };
  return { deps, listeners, unsubscribes };
}

const ready = (id: string): CalendarsSnapshot => ({
  calendars: [{ id, joinedAt: 1, pendingWrite: false }],
  fromServer: true,
});
const none: CalendarsSnapshot = { calendars: [], fromServer: true };

describe('useMyCalendar', () => {
  test('is loading until the calendar is known, then ready', async () => {
    const { deps, listeners } = fakeDeps();
    const { result } = await renderHook(() => useMyCalendar(deps, { uid: 'a', displayName: 'A' }));
    expect(result.current).toEqual({ status: 'loading' });

    await act(async () => listeners.a(ready('a')));
    expect(result.current).toEqual({ status: 'ready', calendarId: 'a' });
  });

  test('a different account starts over and ignores the old one', async () => {
    const { deps, listeners, unsubscribes } = fakeDeps();
    const { result, rerender } = await renderHook((user: User) => useMyCalendar(deps, user), {
      initialProps: { uid: 'a', displayName: 'A' },
    });
    await act(async () => listeners.a(ready('a')));

    await rerender({ uid: 'b', displayName: 'B' });
    expect(unsubscribes.a).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ status: 'loading' });

    await act(async () => listeners.a(ready('a')));
    expect(result.current).toEqual({ status: 'loading' });
  });

  test('a guest who creates an account gets invites to their new email, without restarting', async () => {
    const { deps, listeners } = fakeDeps();
    const { rerender } = await renderHook((user: User) => useMyCalendar(deps, user), {
      initialProps: { uid: 'a', displayName: null, email: null } as User,
    });
    await rerender({ uid: 'a', displayName: 'Mia', email: 'mia@b.co' });
    expect(deps.listen).toHaveBeenCalledTimes(1);

    await act(async () => listeners.a(none));
    expect(deps.findInvites).toHaveBeenCalledWith('mia@b.co');
  });

  test('a name change for the same account does not restart, and creating uses the latest name', async () => {
    const { deps, listeners } = fakeDeps();
    const { rerender } = await renderHook((user: User) => useMyCalendar(deps, user), {
      initialProps: { uid: 'a', displayName: null as string | null },
    });
    await rerender({ uid: 'a', displayName: 'Alex' });
    expect(deps.listen).toHaveBeenCalledTimes(1);

    await act(async () => listeners.a(none));
    expect(deps.create).toHaveBeenCalledWith('a', 'Alex');
  });

  test('without any name the calendar uses the default member name', async () => {
    const { deps, listeners } = fakeDeps();
    await renderHook(() => useMyCalendar(deps, { uid: 'a', displayName: null }));
    await act(async () => listeners.a(none));
    expect(deps.create).toHaveBeenCalledWith('a', DEFAULT_MEMBER_NAME);
  });

  test('stops listening on unmount', async () => {
    const { deps, unsubscribes } = fakeDeps();
    const { unmount } = await renderHook(() => useMyCalendar(deps, { uid: 'a', displayName: 'A' }));
    await unmount();
    expect(unsubscribes.a).toHaveBeenCalledTimes(1);
  });
});
