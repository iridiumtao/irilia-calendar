import { fireEvent, render, screen } from '@testing-library/react-native';
import { SignInScreen } from './SignInScreen';

const setup = async (overrides: Partial<React.ComponentProps<typeof SignInScreen>> = {}) => {
  const props = {
    signIn: jest.fn(() => Promise.resolve()),
    signUp: jest.fn(() => Promise.resolve()),
    ...overrides,
  };
  await render(<SignInScreen {...props} />);
  return props;
};

describe('SignInScreen', () => {
  it('signs in with the trimmed email', async () => {
    const { signIn } = await setup();
    await fireEvent.changeText(screen.getByLabelText('Email'), ' a@b.co ');
    await fireEvent.changeText(screen.getByLabelText('密碼'), 'secret1');
    await fireEvent.press(screen.getByRole('button', { name: '登入' }));
    expect(signIn).toHaveBeenCalledWith('a@b.co', 'secret1');
  });

  it('shows field errors and does not call Firebase when fields are empty', async () => {
    const { signIn } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: '登入' }));
    expect(screen.getByText('請輸入 Email。')).toBeTruthy();
    expect(screen.getByText('請輸入密碼。')).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('shows the Firebase error in the user’s words', async () => {
    const signIn = jest.fn(() =>
      Promise.reject(Object.assign(new Error('x'), { code: 'auth/invalid-credential' })),
    );
    await setup({ signIn });
    await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
    await fireEvent.changeText(screen.getByLabelText('密碼'), 'wrong');
    await fireEvent.press(screen.getByRole('button', { name: '登入' }));
    expect(await screen.findByText('Email 或密碼不正確。')).toBeTruthy();
  });

  it('creates an account with a name', async () => {
    const { signUp } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: '還沒有帳號？建立帳號' }));
    await fireEvent.changeText(screen.getByLabelText('名字'), 'Iri');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.co');
    await fireEvent.changeText(screen.getByLabelText('密碼'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: '建立帳號' }));
    expect(signUp).toHaveBeenCalledWith('Iri', 'a@b.co', '123456');
  });
});
