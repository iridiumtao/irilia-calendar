import { fireEvent, render, screen } from '@testing-library/react-native';

import { EmailNotVerifiedError } from '../../calendar/myCalendar';
import { OwnCalendarSharedError } from '../../data/switchCalendar';
import { InviteStatus, Role, type InviteEntry } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import { InviteCard, SwitchDialog, type SwitchFrom } from './SwitchInvite';

jest.mock('@react-native-firebase/firestore', () => ({}));

const invite: InviteEntry = {
  id: 'leo_mia@example.test',
  calendarId: 'leo',
  email: 'mia@example.test',
  role: Role.Editor,
  invitedBy: 'leo',
  invitedByEmail: 'leo@example.test',
  status: InviteStatus.Pending,
  createdAt: null as never,
};

const renderDialog = async (from: SwitchFrom, onSwitch = jest.fn(async () => {}), withdrawn = false) => {
  const props = {
    invite,
    from,
    myEmail: 'mia@example.test',
    verifyLink: { resend: jest.fn(), retryAfterMs: () => 0 },
    onSwitch,
    withdrawn,
    onClose: jest.fn(),
  };
  await render(<SwitchDialog {...props} />);
  return props;
};

describe('switching to an invited calendar', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('shows who invited you, with Take a look and Not now', async () => {
    const onLook = jest.fn();
    const onLater = jest.fn();
    await render(<InviteCard invite={invite} onLook={onLook} onLater={onLater} />);
    expect(screen.getByText('leo@example.test invited you to plan together')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Take a look' }));
    expect(onLook).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(onLater).toHaveBeenCalled();
  });

  it('says your own calendar closes without merging, and switches only on confirm', async () => {
    const props = await renderDialog('own');
    expect(screen.getByText('Switch to leo@example.test’s calendar?')).toBeTruthy();
    expect(screen.getByText(/Your own calendar will be closed, not merged/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Stay' }));
    expect(props.onSwitch).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Switch calendars' }));
    expect(props.onSwitch).toHaveBeenCalled();
    // Busy until the new calendar replaces this screen.
    expect(screen.getByRole('button', { name: 'Switch calendars' })).toBeDisabled();
  });

  it('closes when the invite is withdrawn while you decide, but not while switching', async () => {
    const props = await renderDialog(
      'own',
      jest.fn(() => new Promise<void>(() => {})),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Switch calendars' }));
    // The switch takes the invite out of the list on this phone first.
    await screen.rerender(<SwitchDialog {...props} withdrawn />);
    expect(props.onClose).not.toHaveBeenCalled();

    const idle = await renderDialog('own', undefined, true);
    expect(idle.onClose).toHaveBeenCalled();
  });

  it('says you leave the calendar you are in when it isn’t yours', async () => {
    await renderDialog('member');
    expect(screen.getByText(/You’ll leave the calendar you’re in now/)).toBeTruthy();
  });

  it('explains why you can’t switch while others are in your calendar', async () => {
    const props = await renderDialog('shared');
    expect(screen.getByText(/has other people in it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Switch calendars' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'OK' }));
    expect(props.onClose).toHaveBeenCalled();
  });

  it('asks to verify the email when that is what stopped it', async () => {
    await renderDialog(
      'own',
      jest.fn(async () => {
        throw new EmailNotVerifiedError();
      }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Switch calendars' }));
    expect(
      await screen.findByText(/Open the link we sent to mia@example.test, then tap Switch calendars again/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send the link again' })).toBeTruthy();
  });

  it('explains a calendar that gained a member meanwhile', async () => {
    await renderDialog(
      'own',
      jest.fn(async () => {
        throw new OwnCalendarSharedError();
      }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Switch calendars' }));
    expect(await screen.findByText(/has other people in it/)).toBeTruthy();
  });

  it('says to try again when the switch didn’t go through', async () => {
    await renderDialog(
      'own',
      jest.fn(async () => Promise.reject(new Error('unavailable'))),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Switch calendars' }));
    expect(await screen.findByText(/You didn’t switch yet/)).toBeTruthy();
  });
});
