import { fireEvent, render, screen } from '@testing-library/react-native';

import { EmailNotVerifiedError } from '../calendar/myCalendar';
import { Role } from '../model/mealPlan';
import { ShareCalendarScreen } from './ShareCalendarScreen';
import { sampleInvite } from './testInvite';

const setup = async (overrides: Partial<React.ComponentProps<typeof ShareCalendarScreen>> = {}) => {
  const props = {
    invites: [],
    invite: jest.fn(() => Promise.resolve()),
    cancel: jest.fn(() => Promise.resolve()),
    onClose: jest.fn(),
    ...overrides,
  };
  await render(<ShareCalendarScreen {...props} />);
  return props;
};

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

describe('ShareCalendarScreen (placeholder)', () => {
  it('invites the trimmed email as an editor by default, or as a viewer', async () => {
    const { invite } = await setup();
    await fireEvent.changeText(screen.getByLabelText('對方的 Email'), ' a@b.co ');
    await fireEvent.press(screen.getByRole('button', { name: '寄出邀請' }));
    expect(invite).toHaveBeenCalledWith('a@b.co', Role.Editor);

    await fireEvent.changeText(screen.getByLabelText('對方的 Email'), 'c@d.co');
    await fireEvent.press(screen.getByRole('button', { name: '只能查看' }));
    await fireEvent.press(screen.getByRole('button', { name: '寄出邀請' }));
    expect(invite).toHaveBeenLastCalledWith('c@d.co', Role.Viewer);
  });

  it('does not send without an email', async () => {
    const { invite } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: '寄出邀請' }));
    expect(invite).not.toHaveBeenCalled();
    expect(screen.getByText('請輸入 Email。')).toBeTruthy();
  });

  it('asks the owner to verify their own email first', async () => {
    await setup({ invite: jest.fn(() => Promise.reject(new EmailNotVerifiedError())) });
    await fireEvent.changeText(screen.getByLabelText('對方的 Email'), 'a@b.co');
    await fireEvent.press(screen.getByRole('button', { name: '寄出邀請' }));
    expect(await screen.findByText(/先到信箱/)).toBeTruthy();
  });

  it('lists pending invites with a cancel button', async () => {
    const { cancel } = await setup({ invites: [sampleInvite()] });
    expect(screen.getByText(/me@x.co/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '取消邀請' }));
    expect(cancel).toHaveBeenCalledWith('me@x.co');
  });
});
