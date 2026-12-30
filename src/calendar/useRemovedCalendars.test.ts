import { act, renderHook } from '@testing-library/react-native';

import {
  createRemovedCalendarsStore,
  type RemovedCalendarsState,
  type RemovedCalendarsStore,
} from './removedCalendars';
import { useRemovedCalendars } from './useRemovedCalendars';

const memoryStore = () => {
  let saved: RemovedCalendarsState = { lastOpen: null, removed: [] };
  return createRemovedCalendarsStore({ read: () => saved, save: (r) => (saved = r) }, { now: () => 1 });
};

describe('useRemovedCalendars', () => {
  test('shows a new removal as the notice until it is seen, and keeps it in the list', async () => {
    const store = memoryStore();
    const { result } = await renderHook(() => useRemovedCalendars(store));
    expect(result.current.notice).toBeNull();

    await act(async () => store.record('partner'));
    expect(result.current.notice?.calendarId).toBe('partner');

    await act(async () => result.current.markSeen('partner'));
    expect(result.current.notice).toBeNull();
    expect(result.current.removed.map((r) => r.calendarId)).toEqual(['partner']);
  });

  test('never shows the previous account’s removals', async () => {
    const first = memoryStore();
    first.record('partner');
    const second = memoryStore();
    const { result, rerender } = await renderHook((store: RemovedCalendarsStore) => useRemovedCalendars(store), {
      initialProps: first,
    });
    expect(result.current.notice?.calendarId).toBe('partner');
    await rerender(second);
    expect(result.current.notice).toBeNull();
  });
});
