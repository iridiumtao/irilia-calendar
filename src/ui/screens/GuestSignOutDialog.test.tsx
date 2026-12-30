import { fireEvent, render, screen } from '@testing-library/react-native';

import { setLanguageForTests } from '../i18n';
import { GuestSignOutDialog } from './GuestSignOutDialog';

describe('GuestSignOutDialog', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('offers an account, staying, and signing out', async () => {
    const props = { onCreateAccount: jest.fn(), onStay: jest.fn(), onSignOut: jest.fn() };
    await render(<GuestSignOutDialog {...props} />);
    expect(screen.getByText('You won’t be able to get this calendar back')).toBeTruthy();
    await fireEvent.press(screen.getByText('Create account'));
    expect(props.onCreateAccount).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Stay signed in'));
    expect(props.onStay).toHaveBeenCalledTimes(1);
    expect(props.onSignOut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Sign out anyway'));
    expect(props.onSignOut).toHaveBeenCalledTimes(1);
  });
});
