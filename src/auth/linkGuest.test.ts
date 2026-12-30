import { linkGuestWith } from './linkGuest';

const setup = (overrides: Partial<Parameters<typeof linkGuestWith>[0]> = {}) => {
  const calls: string[] = [];
  const deps = {
    link: jest.fn(async () => {
      calls.push('link');
      return { uid: 'g' };
    }),
    refreshToken: jest.fn(async () => {
      calls.push('refreshToken');
    }),
    reemitUser: jest.fn(() => {
      calls.push('reemitUser');
    }),
    ...overrides,
  };
  return { calls, deps };
};

describe('linkGuestWith', () => {
  it('refreshes the token Security Rules read before the screens see the email', async () => {
    const { calls, deps } = setup();
    await expect(linkGuestWith(deps, 'a@b.co', 'secret1')).resolves.toEqual({ uid: 'g' });
    expect(calls).toEqual(['link', 'refreshToken', 'reemitUser']);
  });

  it('is still linked when the refresh fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { deps } = setup({ refreshToken: jest.fn(() => Promise.reject(new Error('offline'))) });
    await expect(linkGuestWith(deps, 'a@b.co', 'secret1')).resolves.toEqual({ uid: 'g' });
    expect(deps.reemitUser).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('changes nothing when linking fails', async () => {
    const error = { code: 'auth/email-already-in-use' };
    const { deps } = setup({ link: jest.fn(() => Promise.reject(error)) });
    await expect(linkGuestWith(deps, 'a@b.co', 'secret1')).rejects.toBe(error);
    expect(deps.reemitUser).not.toHaveBeenCalled();
  });
});
