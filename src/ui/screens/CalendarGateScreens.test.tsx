import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { EmailNotVerifiedError } from '../../calendar/myCalendar';
import { InviteStatus, Role, type InviteEntry } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import { CalendarErrorScreen, CalendarLoadingScreen, InviteScreen } from './CalendarGateScreens';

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

  describe('invite screen', () => {
    const invite = (email: string, role: Role.Editor | Role.Viewer = Role.Editor): InviteEntry => ({
      id: `cal_${email}`,
      calendarId: 'cal',
      email: 'me@example.test',
      role,
      invitedBy: 'owner',
      invitedByEmail: email,
      status: InviteStatus.Pending,
      createdAt: null as never,
    });

    const renderInvites = (overrides: Partial<React.ComponentProps<typeof InviteScreen>> = {}) => {
      const props = {
        email: 'me@example.test',
        invites: [invite('mia@example.test')],
        onAccept: jest.fn(async () => {}),
        onStartOwnCalendar: jest.fn(),
        findInviteByCode: jest.fn(async (): Promise<InviteEntry | null> => null),
        emailVerified: true,
        verifyLink: {
          resend: jest.fn(async () => ({ status: 'sent' as const, email: 'me@example.test', retryAfterMs: 60_000 })),
          retryAfterMs: jest.fn(() => 0),
        },
        onSignOut: jest.fn(),
        signingOut: false,
        ...overrides,
      };
      return { props, view: render(<InviteScreen {...props} />) };
    };

    it('shows who invited you and joins on tap', async () => {
      const { props, view } = renderInvites();
      await view;
      expect(screen.getByText('mia@example.test invited you')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
      expect(props.onAccept).toHaveBeenCalledWith(props.invites[0]);
    });

    it('names each inviter on its button when there are several', async () => {
      const { view } = renderInvites({
        invites: [invite('mia@example.test'), invite('leo@example.test', Role.Viewer)],
      });
      await view;
      expect(screen.getByRole('button', { name: 'Join leo@example.test’s calendar' })).toBeTruthy();
      expect(screen.getByText('See everything, but not change anything')).toBeTruthy();
    });

    it('asks to verify the email and can send the link again', async () => {
      const { props, view } = renderInvites({
        onAccept: jest.fn(async () => {
          throw new EmailNotVerifiedError();
        }),
      });
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
      expect(await screen.findByText('Verify your email first')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Send the link again' }));
      expect(props.verifyLink.resend).toHaveBeenCalled();
      expect(await screen.findByText(/Sent to me@example.test/)).toBeTruthy();
      // A minute before the next send, counted down on the button.
      expect(screen.getByRole('button', { name: 'Send again in 60s' })).toBeDisabled();
    });

    it('asks to verify before the first tap when the email isn’t verified yet', async () => {
      const { view } = renderInvites({ emailVerified: false });
      await view;
      expect(screen.getByText('Verify your email first')).toBeTruthy();
      expect(screen.getByText(/Open the link we sent to me@example.test, then come back and tap Join/)).toBeTruthy();
    });

    it('joins with a code instead of verifying, after showing who the invite is from', async () => {
      const found = { ...invite('leo@example.test', Role.Viewer), id: 'leo_x', code: 'K7mQ29xRTb' };
      const { props, view } = renderInvites({ emailVerified: false, findInviteByCode: jest.fn(async () => found) });
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Use an invite code instead' }));
      expect(screen.queryByText('Verify your email first')).toBeNull();
      await fireEvent.changeText(screen.getByLabelText('Invite code'), 'K7mQ2-9xRTb');
      await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

      expect(await screen.findByText('leo@example.test invited you')).toBeTruthy();
      expect(screen.queryByText('mia@example.test invited you')).toBeNull();
      expect(props.onAccept).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
      expect(props.onAccept).toHaveBeenCalledWith(found);
    });

    it('offers the code form and the other invites again when joining with a code fails', async () => {
      const found = { ...invite('leo@example.test'), id: 'leo_x', code: 'K7mQ29xRTb' };
      const { view } = renderInvites({
        emailVerified: false,
        findInviteByCode: jest.fn(async () => found),
        onAccept: jest.fn(async () => Promise.reject(new Error('cancelled meanwhile'))),
      });
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Use an invite code instead' }));
      await fireEvent.changeText(screen.getByLabelText('Invite code'), 'K7mQ2-9xRTb');
      await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
      await screen.findByText('leo@example.test invited you');
      await fireEvent.press(screen.getByRole('button', { name: 'Join' }));

      expect(await screen.findByText(/didn’t join yet/)).toBeTruthy();
      expect(screen.getByLabelText('Invite code')).toBeTruthy();
      expect(screen.getByText('mia@example.test invited you')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Verify my email instead' }));
      expect(screen.getByText('Verify your email first')).toBeTruthy();
    });

    it('can go back from an invite found by its code, to the other invites or another code', async () => {
      const found = { ...invite('leo@example.test'), id: 'leo_x', code: 'K7mQ29xRTb' };
      const { view } = renderInvites({ emailVerified: false, findInviteByCode: jest.fn(async () => found) });
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Use an invite code instead' }));
      await fireEvent.changeText(screen.getByLabelText('Invite code'), 'K7mQ2-9xRTb');
      await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
      await screen.findByText('leo@example.test invited you');
      await fireEvent.press(screen.getByRole('button', { name: 'Choose another invite' }));

      expect(screen.queryByText('leo@example.test invited you')).toBeNull();
      expect(screen.getByText('mia@example.test invited you')).toBeTruthy();
      expect(screen.getByLabelText('Invite code')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Verify my email instead' }));
      expect(screen.getByText('Verify your email first')).toBeTruthy();
    });

    it('asks to verify when an email invite is chosen while the code form is open', async () => {
      const { view } = renderInvites({
        emailVerified: false,
        onAccept: jest.fn(async () => Promise.reject(new EmailNotVerifiedError())),
      });
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Use an invite code instead' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
      expect(await screen.findByText('Verify your email first')).toBeTruthy();
    });

    it('can go back from the code to verifying the email', async () => {
      const { view } = renderInvites({ emailVerified: false });
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Use an invite code instead' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Verify my email instead' }));
      expect(screen.getByText('Verify your email first')).toBeTruthy();
    });

    it('says to try again when joining fails for another reason', async () => {
      const { view } = renderInvites({ onAccept: jest.fn(async () => Promise.reject(new Error('offline'))) });
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/didn’t join yet/);
    });

    it('can start your own calendar instead', async () => {
      const { props, view } = renderInvites();
      await view;
      await fireEvent.press(screen.getByRole('button', { name: 'Start my own calendar' }));
      expect(props.onStartOwnCalendar).toHaveBeenCalled();
    });
  });
});
