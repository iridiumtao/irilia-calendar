import { act, renderHook } from '@testing-library/react-native';

import { InviteStatus, Role, type InviteEntry } from '../model/mealPlan';
import { EmailNotVerifiedError } from './myCalendar';
import { useInvitesForMe, type InvitesForMeDeps } from './useInvitesForMe';

const invite = (calendarId: string): InviteEntry => ({
  id: `${calendarId}_me@example.test`,
  calendarId,
  email: 'me@example.test',
  role: Role.Editor,
  invitedBy: calendarId,
  invitedByEmail: `${calendarId}@example.test`,
  status: InviteStatus.Pending,
  createdAt: null as never,
});

function fakeDeps(verified = true) {
  let push: (invites: InviteEntry[]) => void = () => {};
  const deps: InvitesForMeDeps = {
    listen: jest.fn((_email, onChange) => {
      push = (invites) => onChange({ invites, fromServer: true });
      return jest.fn();
    }),
    ensureVerifiedEmail: jest.fn(async () => verified),
    switchTo: jest.fn(async () => {}),
  };
  return { deps, push: (invites: InviteEntry[]) => push(invites) };
}

describe('useInvitesForMe', () => {
  test('lists invites to other calendars than the one I am in', async () => {
    const { deps, push } = fakeDeps();
    const { result } = await renderHook(() => useInvitesForMe(deps, 'me@example.test', 'mine'));
    await act(async () => push([invite('mine'), invite('mia')]));
    expect(result.current.invites.map((i) => i.calendarId)).toEqual(['mia']);
  });

  test('listens to nothing without an email', async () => {
    const { deps } = fakeDeps();
    const { result } = await renderHook(() => useInvitesForMe(deps, null, 'mine'));
    expect(deps.listen).not.toHaveBeenCalled();
    expect(result.current.invites).toEqual([]);
  });

  test('refreshes the sign-in, then switches', async () => {
    const { deps } = fakeDeps();
    const { result } = await renderHook(() => useInvitesForMe(deps, 'me@example.test', 'mine'));
    await result.current.accept(invite('mia'));
    expect(deps.ensureVerifiedEmail).toHaveBeenCalled();
    expect(deps.switchTo).toHaveBeenCalledWith(invite('mia'));
  });

  test('does not switch until the email is verified', async () => {
    const { deps } = fakeDeps(false);
    const { result } = await renderHook(() => useInvitesForMe(deps, 'me@example.test', 'mine'));
    await expect(result.current.accept(invite('mia'))).rejects.toBeInstanceOf(EmailNotVerifiedError);
    expect(deps.switchTo).not.toHaveBeenCalled();
  });

  test('switches without a verified email when the invite was found by its code', async () => {
    const { deps } = fakeDeps(false);
    const { result } = await renderHook(() => useInvitesForMe(deps, null, 'mine'));
    const byCode = { ...invite('mia'), code: 'K7mQ29xRTb' };
    await result.current.accept(byCode);
    expect(deps.switchTo).toHaveBeenCalledWith(byCode);
  });
});
