import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setLanguageForTests } from '../i18n';
import { CalendarErrorScreen, CalendarLoadingScreen } from './CalendarGateScreens';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

describe('calendar gate screens', () => {
  beforeEach(() => setLanguageForTests('en'));
  afterEach(() => jest.useRealTimers());

  it('lets the user sign out while loading, and says why after a while', async () => {
    jest.useFakeTimers();
    const onSignOut = jest.fn();
    await render(<CalendarLoadingScreen onSignOut={onSignOut} signingOut={false} />);
    expect(screen.queryByRole('alert')).toBeNull();

    await act(() => jest.advanceTimersByTime(6000));
    expect(screen.getByRole('alert')).toHaveTextContent(/needs the internet the first time/);

    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(onSignOut).toHaveBeenCalled();
  });

  it('offers to try again when the calendar did not open', async () => {
    const onRetry = jest.fn();
    await render(<CalendarErrorScreen onRetry={onRetry} onSignOut={jest.fn()} signingOut={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
