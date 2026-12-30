import { act, renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { setLanguageForTests } from './i18n';
import { useSignOut } from './useSignOut';

const setup = async (options: { isGuest: boolean; unsynced?: boolean }) => {
  const deps = {
    checkUnsyncedChanges: jest.fn(async () => options.unsynced ?? false),
    signOut: jest.fn(async () => {}),
  };
  const { result } = await renderHook(() => useSignOut(deps, options.isGuest));
  await act(async () => {
    await result.current.signOut();
  });
  return { deps, result };
};

describe('useSignOut', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    setLanguageForTests('en');
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => alert.mockRestore());

  it('signs an account out without asking when everything is sent', async () => {
    const { deps } = await setup({ isGuest: false });
    expect(alert).not.toHaveBeenCalled();
    expect(deps.signOut).toHaveBeenCalled();
  });

  it('warns about changes not sent yet', async () => {
    const { deps } = await setup({ isGuest: false, unsynced: true });
    expect(alert.mock.calls[0][0]).toBe('Some changes haven’t been sent yet');
    expect(deps.signOut).not.toHaveBeenCalled();
  });

  it('always asks a guest first, who cannot come back, and signs out only when they insist', async () => {
    const { deps, result } = await setup({ isGuest: true });
    expect(result.current.askingGuest).toBe(true);
    expect(deps.signOut).not.toHaveBeenCalled();
    await act(async () => result.current.signOutAnyway());
    expect(deps.signOut).toHaveBeenCalled();
    expect(result.current.askingGuest).toBe(false);
  });

  it('lets a guest stay, and asks again next time', async () => {
    const { deps, result } = await setup({ isGuest: true });
    await act(async () => result.current.stay());
    expect(result.current).toMatchObject({ askingGuest: false, busy: false });
    await act(async () => result.current.signOut());
    expect(result.current.askingGuest).toBe(true);
    expect(deps.signOut).not.toHaveBeenCalled();
  });
});
