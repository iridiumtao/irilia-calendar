import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { setLanguageForTests } from '../i18n';
import { CreateAccountScreen } from './CreateAccountScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const setup = async (createAccount: jest.Mock) => {
  const onClose = jest.fn();
  await render(<CreateAccountScreen createAccount={createAccount} onClose={onClose} />);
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

  it.each(['auth/email-already-in-use', 'auth/credential-already-in-use'])(
    'says what to do when the email has an account (%s), and stays open',
    async (code) => {
      const { onClose } = await setup(jest.fn(() => Promise.reject({ code })));
      expect(await screen.findByText('This email already has an account')).toBeTruthy();
      expect(screen.getByText(/Use another email, or sign out/)).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();
    },
  );

  it('has no way to sign in to another account, which would leave this calendar behind', async () => {
    await setup(jest.fn(() => Promise.resolve()));
    expect(screen.queryByText('Already have an account? Sign in')).toBeNull();
  });
});
