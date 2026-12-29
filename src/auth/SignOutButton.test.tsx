import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SignOutButton } from './SignOutButton';

type AlertButton = { text?: string; onPress?: () => void };

describe('SignOutButton', () => {
  const alertSpy = jest.spyOn(Alert, 'alert');
  afterEach(() => alertSpy.mockReset());

  it('signs out quietly when everything is synced', async () => {
    const signOut = jest.fn(() => Promise.resolve());
    await render(<SignOutButton checkUnsyncedChanges={async () => false} signOut={signOut} />);
    await fireEvent.press(screen.getByRole('button', { name: '登出' }));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('warns first and stays signed in by default when edits are unsynced', async () => {
    const signOut = jest.fn(() => Promise.resolve());
    await render(<SignOutButton checkUnsyncedChanges={async () => true} signOut={signOut} />);
    await fireEvent.press(screen.getByRole('button', { name: '登出' }));
    expect(alertSpy).toHaveBeenCalledWith('有修改還沒上傳', expect.any(String), expect.any(Array));
    expect(signOut).not.toHaveBeenCalled();

    const buttons = alertSpy.mock.calls[0][2] as AlertButton[];
    buttons.find((b) => b.text === '仍要登出')?.onPress?.();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('tells the user when sign-out fails', async () => {
    const signOut = jest.fn(() => Promise.reject(new Error('x')));
    await render(<SignOutButton checkUnsyncedChanges={async () => false} signOut={signOut} />);
    await fireEvent.press(screen.getByRole('button', { name: '登出' }));
    expect(alertSpy).toHaveBeenCalledWith('沒有登出', '請再試一次。');
  });
});
