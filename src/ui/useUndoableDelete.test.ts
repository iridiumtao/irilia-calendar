import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { UNDO_MS, useUndoableDelete } from './useUndoableDelete';

describe('useUndoableDelete', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('hides at once and deletes only after the Undo time', async () => {
    const commit = jest.fn();
    const { result } = await renderHook(() => useUndoableDelete());
    await act(() => result.current.remove('meal:a', 'mealDeleted', commit));
    expect(result.current.hidden).toBe('meal:a');
    expect(result.current.text).toBe('mealDeleted');
    expect(commit).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(UNDO_MS));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(result.current.hidden).toBeNull();
  });

  it('never deletes after Undo', async () => {
    const commit = jest.fn();
    const { result } = await renderHook(() => useUndoableDelete());
    await act(() => result.current.remove('trip:a', 'tripDeleted', commit));
    await act(() => result.current.undo());
    await act(() => jest.advanceTimersByTime(UNDO_MS));
    expect(commit).not.toHaveBeenCalled();
    expect(result.current.hidden).toBeNull();
  });

  it('saves the waiting delete when another one starts, or when the app is closed', async () => {
    const first = jest.fn();
    const second = jest.fn();
    const spy = jest.spyOn(AppState, 'addEventListener');
    const { result, unmount } = await renderHook(() => useUndoableDelete());
    await act(() => result.current.remove('item:a:1', 'itemRemoved', first));
    await act(() => result.current.remove('item:a:2', 'itemRemoved', second));
    expect(first).toHaveBeenCalledTimes(1);
    expect(result.current.hidden).toBe('item:a:2');
    const onChange = spy.mock.calls.at(-1)![1] as (state: string) => void;
    await act(() => onChange('background'));
    expect(second).toHaveBeenCalledTimes(1);
    await unmount();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
