import { sendInvite } from './sendInvite';

describe('sendInvite', () => {
  it('refreshes the sign-in before inviting, so a just-verified email counts', async () => {
    const calls: string[] = [];
    const result = await sendInvite({
      ensureVerifiedEmail: async () => {
        calls.push('refresh');
        return true;
      },
      invite: async () => {
        calls.push('invite');
      },
    });
    expect(result).toBe('sent');
    expect(calls).toEqual(['refresh', 'invite']);
  });

  it('does not invite while the email is not verified', async () => {
    const invite = jest.fn(async () => {});
    expect(await sendInvite({ ensureVerifiedEmail: async () => false, invite })).toBe('notVerified');
    expect(invite).not.toHaveBeenCalled();
  });

  it('reports a failed refresh or write as failed', async () => {
    const offline = async () => Promise.reject(new Error('offline'));
    expect(await sendInvite({ ensureVerifiedEmail: offline, invite: async () => {} })).toBe('failed');
    expect(await sendInvite({ ensureVerifiedEmail: async () => true, invite: offline })).toBe('failed');
  });
});
