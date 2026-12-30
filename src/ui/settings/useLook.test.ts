import { act, renderHook } from '@testing-library/react-native';
import { onSnapshot, setDoc } from '@react-native-firebase/firestore';

import type { CalendarContext } from '../../data/context';
import { DEFAULT_BACKGROUND, DEFAULT_MY_COLOR } from '../../model/appearanceDefaults';
import { useLook } from './useLook';

jest.mock('@react-native-firebase/firestore', () => ({
  doc: (_db: unknown, ...segments: string[]) => segments.join('/'),
  onSnapshot: jest.fn(),
  setDoc: jest.fn(),
}));

const ctx = { db: {}, calendarId: 'family', uid: 'mia' } as CalendarContext;
const PERSONAL = 'users/mia/settings/personal';

type Send = (snapshot: { data: () => unknown; metadata: { fromCache: boolean } }) => void;
const stop = jest.fn();
let send: Record<string, Send>;

beforeEach(() => {
  jest.clearAllMocks();
  send = {};
  jest.mocked(setDoc).mockResolvedValue(undefined);
  jest.mocked(onSnapshot).mockImplementation(((ref: string, ...rest: unknown[]) => {
    send[ref] = rest.find((arg) => typeof arg === 'function') as Send;
    return () => stop(ref);
  }) as unknown as typeof onSnapshot);
});

const arrives = (data: unknown) => act(async () => send[PERSONAL]({ data: () => data, metadata: { fromCache: false } }));

describe('personal settings in useLook', () => {
  it('shows the defaults, then what the account has, and follows changes from another phone', async () => {
    const { result, unmount } = await renderHook(() => useLook(ctx, []));
    expect(result.current.background).toBe(DEFAULT_BACKGROUND);
    expect(result.current.memberColor('mia')).toBe(DEFAULT_MY_COLOR);

    await arrives({ background: '#FFF7EC', members: { mia: '#123ABC' }, showTypeNames: true });
    expect(result.current.background).toBe('#FFF7EC');
    expect(result.current.memberColor('mia')).toBe('#123ABC');
    expect(result.current.showTypeNames).toBe(true);

    await arrives({ showTypeNames: false });
    expect(result.current.background).toBe(DEFAULT_BACKGROUND);
    expect(result.current.showTypeNames).toBe(false);

    await unmount();
    expect(stop).toHaveBeenCalledWith(PERSONAL);
  });

  it('shows a change at once, before the listener reports it, and writes only that setting', async () => {
    const { result } = await renderHook(() => useLook(ctx, []));
    await act(async () => void result.current.setShowTypeNames(true));
    expect(result.current.showTypeNames).toBe(true);
    expect(setDoc).toHaveBeenCalledWith(PERSONAL, { showTypeNames: true }, { merge: true });
  });

  it('clears and restores the theme colors without touching the other setting', async () => {
    const { result } = await renderHook(() => useLook(ctx, []));
    await arrives({ background: '#FFF7EC', members: { mia: '#123ABC' }, showTypeNames: true });
    const before = result.current.saved;

    await act(async () => void result.current.clearThemeColors());
    expect(result.current.background).toBe(DEFAULT_BACKGROUND);
    expect(result.current.showTypeNames).toBe(true);

    await act(async () => void result.current.restoreThemeColors(before));
    expect(result.current.background).toBe('#FFF7EC');
    expect(result.current.memberColor('mia')).toBe('#123ABC');
    expect(setDoc).toHaveBeenLastCalledWith(PERSONAL, before, { mergeFields: ['background', 'members'] });
  });
});
