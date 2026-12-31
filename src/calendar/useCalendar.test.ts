import { act, renderHook } from '@testing-library/react-native';

import { Role, MemberPicture } from '../model/mealPlan';
import type { CalendarListing, ListenCalendar } from './calendarInfo';
import { useCalendar } from './useCalendar';

function fakeListen() {
  const calls: Array<{
    calendarId: string;
    uid: string;
    onChange: (c: CalendarListing) => void;
    onError: (e: unknown) => void;
    unsubscribe: jest.Mock;
  }> = [];
  const listen: ListenCalendar = jest.fn((calendarId, uid, onChange, onError) => {
    const unsubscribe = jest.fn();
    calls.push({ calendarId, uid, onChange, onError, unsubscribe });
    return unsubscribe;
  });
  return { listen, calls };
}

const listing = (myRole: Role | null): CalendarListing => ({
  ownerUid: 'o',
  myRole,
  members: myRole ? [{ uid: 'me', role: myRole, name: 'Me', joinedAt: 1, picture: MemberPicture.Letter, listColors: {} }] : [],
  fromServer: true,
});

describe('useCalendar', () => {
  test('is loading, then ready with my role', async () => {
    const { listen, calls } = fakeListen();
    const { result } = await renderHook(() => useCalendar(listen, 'cal', 'me'));
    expect(result.current).toEqual({ status: 'loading' });

    await act(async () => calls[0].onChange(listing(Role.Viewer)));
    expect(result.current).toEqual({ status: 'ready', calendar: listing(Role.Viewer) });
  });

  test('follows a role change', async () => {
    const { listen, calls } = fakeListen();
    const { result } = await renderHook(() => useCalendar(listen, 'cal', 'me'));
    await act(async () => calls[0].onChange(listing(Role.Editor)));
    await act(async () => calls[0].onChange(listing(Role.Viewer)));
    expect(result.current.status === 'ready' && result.current.calendar.myRole).toBe(Role.Viewer);
  });

  test('reports when the calendar can no longer be read', async () => {
    const { listen, calls } = fakeListen();
    const { result } = await renderHook(() => useCalendar(listen, 'cal', 'me'));
    const error = new Error('permission-denied');
    await act(async () => calls[0].onError(error));
    expect(result.current).toEqual({ status: 'error', error });
  });

  test('another calendar starts over and ignores the old listener', async () => {
    const { listen, calls } = fakeListen();
    const { result, rerender } = await renderHook((id: string) => useCalendar(listen, id, 'me'), {
      initialProps: 'a',
    });
    await act(async () => calls[0].onChange(listing(Role.Owner)));

    await rerender('b');
    expect(calls[0].unsubscribe).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ status: 'loading' });

    await act(async () => calls[0].onChange(listing(Role.Editor)));
    expect(result.current).toEqual({ status: 'loading' });
  });

  test('switching back to a calendar waits for its new listener, not the old role', async () => {
    const { listen, calls } = fakeListen();
    const { result, rerender } = await renderHook((id: string) => useCalendar(listen, id, 'me'), {
      initialProps: 'a',
    });
    await act(async () => calls[0].onChange(listing(Role.Owner)));

    await rerender('b'); // b has not answered yet
    await rerender('a');
    expect(result.current).toEqual({ status: 'loading' });

    await act(async () => calls[2].onChange(listing(Role.Viewer)));
    expect(result.current).toEqual({ status: 'ready', calendar: listing(Role.Viewer) });
  });
});
