import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { setLanguageForTests } from '../i18n';
import { CreateAccountScreen } from './CreateAccountScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const setup = async (createAccount: jest.Mock) => {
  const onClose = jest.fn();
  await render(<CreateAccountScreen createAccount={createAccount} social={{}} onClose={onClose} />);
  await fireEvent.changeText(screen.getByLabelText('Name'), ' Mia ');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'mia@b.co');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret1');
  await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
  return { onClose };
};

describe('CreateAccountScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('creates the account and closes', async () => {
    const createAccount = jest.fn(() => Promise.resolve());
    const { onClose } = await setup(createAccount);
    expect(createAccount).toHaveBeenCalledWith('Mia', 'mia@b.co', 'secret1');
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('says what to do when the email has an account, and stays open', async () => {
    const { onClose } = await setup(jest.fn(() => Promise.reject({ code: 'auth/email-already-in-use' })));
    expect(await screen.findByText('This email already has an account')).toBeTruthy();
    expect(screen.getByText(/Use another email, or sign out/)).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  const pressGoogle = async (google: () => Promise<boolean>) => {
    const onClose = jest.fn();
    await render(<CreateAccountScreen createAccount={jest.fn()} social={{ google }} onClose={onClose} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    return { onClose };
  };

  it('closes once Google is linked, and stays open when its window is closed', async () => {
    const linked = await pressGoogle(() => Promise.resolve(true));
    await waitFor(() => expect(linked.onClose).toHaveBeenCalledTimes(1));
    await screen.unmount();
    const closed = await pressGoogle(() => Promise.resolve(false));
    expect(closed.onClose).not.toHaveBeenCalled();
  });

  it('says what to do when that Google account was used before, and stays open', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { onClose } = await pressGoogle(() => Promise.reject({ code: 'auth/credential-already-in-use' }));
    expect(await screen.findByText('You’ve already used this account here')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('has no way to sign in to another account, which would leave this calendar behind', async () => {
    await setup(jest.fn(() => Promise.resolve()));
    expect(screen.queryByText('Already have an account? Sign in')).toBeNull();
  });
});
