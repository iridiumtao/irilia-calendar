import { fireEvent, render, screen } from '@testing-library/react-native';

import { setLanguageForTests } from '../i18n';
import { SignInScreen } from './SignInScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const setup = async (overrides: Partial<React.ComponentProps<typeof SignInScreen>> = {}) => {
  const props = {
    signIn: jest.fn(() => Promise.resolve()),
    signUp: jest.fn(() => Promise.resolve()),
    signInAsGuest: jest.fn(() => Promise.resolve()),
    social: {},
    ...overrides,
  };
  await render(<SignInScreen {...props} />);
  await fireEvent.press(screen.getByRole('button', { name: 'I already have an account' }));
  return props;
};

describe('SignInScreen', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('signs in with the trimmed email', async () => {
    const { signIn } = await setup();
    await fireEvent.changeText(screen.getByLabelText('Email'), ' a@b.co ');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret1');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(signIn).toHaveBeenCalledWith('a@b.co', 'secret1');
  });

  it('shows the field checks in English and does not call Firebase', async () => {
    const { signIn } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your email.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('shows a wrong password in the user’s words', async () => {
    await setup({ signIn: jest.fn(() => Promise.reject({ code: 'auth/invalid-credential' })) });
    await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'nope12');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is wrong.');
  });

  it('creates an account with a name, straight from the welcome screen', async () => {
    const signUp = jest.fn(() => Promise.resolve());
    await render(<SignInScreen signIn={jest.fn()} signUp={signUp} signInAsGuest={jest.fn()} social={{}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('If someone invited you, use the email they invited.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Name'), ' Mia ');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'mia@b.co');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret1');
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(signUp).toHaveBeenCalledWith('Mia', 'mia@b.co', 'secret1');
  });

  it('starts without an account from the welcome screen, once', async () => {
    const signInAsGuest = jest.fn(() => Promise.resolve());
    await render(<SignInScreen signIn={jest.fn()} signUp={jest.fn()} signInAsGuest={signInAsGuest} social={{}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Use it without an account' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Use it without an account' }));
    expect(signInAsGuest).toHaveBeenCalledTimes(1);
  });

  it('says so when starting without an account fails offline, and lets them try again', async () => {
    const signInAsGuest = jest.fn(() => Promise.reject({ code: 'auth/network-request-failed' }));
    await render(<SignInScreen signIn={jest.fn()} signUp={jest.fn()} signInAsGuest={signInAsGuest} social={{}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Use it without an account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You’re offline. Connect to the internet and try again.');
    await fireEvent.press(screen.getByRole('button', { name: 'Use it without an account' }));
    expect(signInAsGuest).toHaveBeenCalledTimes(2);
  });

  it('continues with Google, once', async () => {
    const google = jest.fn(() => Promise.resolve(true)); // the form stays busy until the auth gate replaces it
    await setup({ social: { google } });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(google).toHaveBeenCalledTimes(1);
  });

  it('continues with Apple', async () => {
    const apple = jest.fn(() => Promise.resolve(true));
    await setup({ social: { apple } });
    await fireEvent(screen.getByTestId('continue-with-apple'), 'buttonPress');
    expect(apple).toHaveBeenCalledTimes(1);
  });

  it('goes back to the form without an error when Google’s window is closed', async () => {
    const google = jest.fn(() => Promise.resolve(false));
    await setup({ social: { google } });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(google).toHaveBeenCalledTimes(2);
  });

  it('says how to sign in when the email was registered another way', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const google = () => Promise.reject({ code: 'auth/account-exists-with-different-credential' });
    await setup({ social: { google } });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This email already has an account. Sign in the way you did before.',
    );
    warn.mockRestore();
  });

  it('offers only email where neither is set up', async () => {
    await setup();
    expect(screen.queryByText('or with email')).toBeNull();
  });

  it('uses Traditional Chinese when the phone does', async () => {
    setLanguageForTests('zh-Hant');
    await render(<SignInScreen signIn={jest.fn()} signUp={jest.fn()} signInAsGuest={jest.fn()} social={{}} />);
    await fireEvent.press(screen.getByRole('button', { name: '我已經有帳號' }));
    await fireEvent.press(screen.getByRole('button', { name: '登入' }));
    expect(screen.getByText('請輸入 Email。')).toBeTruthy();
  });
});
