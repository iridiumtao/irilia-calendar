import { fireEvent, render, screen } from '@testing-library/react-native';

import { InviteStatus, Role, type InviteEntry } from '../../model/mealPlan';
import { setLanguageForTests } from '../i18n';
import { InviteCodeForm } from './InviteCodeForm';

const invite: InviteEntry = {
  id: 'leo_mia@example.test',
  calendarId: 'leo',
  email: 'mia@example.test',
  role: Role.Editor,
  invitedBy: 'leo',
  invitedByEmail: 'leo@example.test',
  status: InviteStatus.Pending,
  createdAt: null as never,
  code: 'K7mQ29xRTb',
};

const enter = async (text: string, findInvite: (code: string) => Promise<InviteEntry | null>) => {
  const onFound = jest.fn();
  await render(<InviteCodeForm findInvite={findInvite} onFound={onFound} />);
  await fireEvent.changeText(screen.getByLabelText('Invite code'), text);
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  return onFound;
};

describe('InviteCodeForm', () => {
  beforeEach(() => setLanguageForTests('en'));

  it('looks up the code however it was typed, and passes on its invite', async () => {
    const find = jest.fn(async () => invite);
    const onFound = await enter(' K7mQ2-9xRTb ', find);
    expect(find).toHaveBeenCalledWith('K7mQ29xRTb');
    expect(onFound).toHaveBeenCalledWith(invite);
  });

  it('says so without asking the server when the text cannot be a code', async () => {
    const find = jest.fn(async () => invite);
    const onFound = await enter('K7mQ2', find);
    expect(screen.getByRole('alert')).toHaveTextContent(/This code doesn’t work/);
    expect(find).not.toHaveBeenCalled();
    expect(onFound).not.toHaveBeenCalled();
    // Typing again takes the message away.
    await fireEvent.changeText(screen.getByLabelText('Invite code'), 'K7mQ29');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('drops an answer that comes after the user has left', async () => {
    const onFound = await enter('K7mQ29xRTb', async () => {
      await screen.unmount();
      return invite;
    });
    expect(onFound).not.toHaveBeenCalled();
  });

  it('says the same for a code that is used, cancelled or unknown', async () => {
    const onFound = await enter('K7mQ29xRTb', async () => null);
    expect(await screen.findByText(/This code doesn’t work/)).toBeTruthy();
    expect(onFound).not.toHaveBeenCalled();
  });

  it('blames the connection, not the code, when the lookup fails', async () => {
    await enter('K7mQ29xRTb', async () => Promise.reject(new Error('unavailable')));
    expect(await screen.findByText(/Check your internet connection/)).toBeTruthy();
    expect(screen.queryByText(/This code doesn’t work/)).toBeNull();
  });
});
