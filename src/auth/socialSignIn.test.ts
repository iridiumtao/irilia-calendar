import { continueWithIdentity, isHiddenEmail, type SocialSignInDeps } from './socialSignIn';

type User = { uid: string; displayName: string | null };

const setup = (user: User, overrides: Partial<SocialSignInDeps<string, User>> = {}) => ({
  enter: jest.fn(() => Promise.resolve(user)),
  setDisplayName: jest.fn(() => Promise.resolve()),
  isLatestUser: jest.fn(() => true),
  reemitUser: jest.fn(),
  ...overrides,
});
const ask = (name: string | null) => () => Promise.resolve({ credential: 'credential', name });

describe('continueWithIdentity', () => {
  it('signs in and keeps the name Firebase already has', async () => {
    const deps = setup({ uid: 'u', displayName: 'Mia' });
    await expect(continueWithIdentity(deps, ask('Mia Chen'))).resolves.toBe(true);
    expect(deps.enter).toHaveBeenCalledWith('credential');
    expect(deps.setDisplayName).not.toHaveBeenCalled();
  });

  it('does nothing when the person closes the Apple or Google window', async () => {
    const deps = setup({ uid: 'u', displayName: null });
    await expect(continueWithIdentity(deps, () => Promise.resolve(null))).resolves.toBe(false);
    expect(deps.enter).not.toHaveBeenCalled();
  });

  it('saves the name when the account has none, as after a guest links', async () => {
    const user = { uid: 'g', displayName: null };
    const deps = setup(user);
    await continueWithIdentity(deps, ask('Mia'));
    expect(deps.setDisplayName).toHaveBeenCalledWith(user, 'Mia');
    expect(deps.reemitUser).toHaveBeenCalledTimes(1);
  });

  it('does not bring an account back on screen after someone else signed in', async () => {
    const deps = setup({ uid: 'g', displayName: null }, { isLatestUser: jest.fn(() => false) });
    await continueWithIdentity(deps, ask('Mia'));
    expect(deps.reemitUser).not.toHaveBeenCalled();
  });

  it('is still signed in when saving the name fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const deps = setup(
      { uid: 'g', displayName: null },
      { setDisplayName: jest.fn(() => Promise.reject(new Error('offline'))) },
    );
    await expect(continueWithIdentity(deps, ask('Mia'))).resolves.toBe(true);
    warn.mockRestore();
  });

  it('passes on why signing in failed', async () => {
    const error = { code: 'auth/credential-already-in-use' };
    const deps = setup({ uid: 'g', displayName: null }, { enter: jest.fn(() => Promise.reject(error)) });
    await expect(continueWithIdentity(deps, ask('Mia'))).rejects.toBe(error);
  });

  it('does not blame an email and password nobody typed', async () => {
    const error = { code: 'auth/invalid-credential' };
    const deps = setup({ uid: 'g', displayName: null }, { enter: jest.fn(() => Promise.reject(error)) });
    await expect(continueWithIdentity(deps, ask('Mia'))).rejects.not.toHaveProperty('code');
  });
});

describe('isHiddenEmail', () => {
  it.each([
    ['x7k2@privaterelay.appleid.com', true],
    ['X7K2@PrivateRelay.AppleID.com', true],
    ['mia@icloud.com', false],
    [null, false],
  ])('%s: %s', (email, hidden) => {
    expect(isHiddenEmail(email)).toBe(hidden);
  });
});
