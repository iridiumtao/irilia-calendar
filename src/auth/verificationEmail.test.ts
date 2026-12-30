import { RESEND_COOLDOWN_MS, createVerificationEmail } from './verificationEmail';

const setup = (overrides: { verified?: boolean; uid?: string | null; send?: () => Promise<void> } = {}) => {
  let now = 1_000_000;
  let uid: string | null = overrides.uid === undefined ? 'u1' : overrides.uid;
  const send = jest.fn(overrides.send ?? (async () => {}));
  const email = createVerificationEmail({
    currentUser: async () => (uid ? { uid, email: 'me@example.test', verified: overrides.verified ?? false } : null),
    send,
    now: () => now,
  });
  return {
    email,
    send,
    advance: (ms: number) => (now += ms),
    switchUser: (next: string | null) => (uid = next),
  };
};

describe('verification email', () => {
  it('sends again and says where it went', async () => {
    const t = setup();
    await expect(t.email.resend()).resolves.toEqual({
      status: 'sent',
      email: 'me@example.test',
      retryAfterMs: RESEND_COOLDOWN_MS,
    });
    expect(t.send).toHaveBeenCalledTimes(1);
  });

  it('waits a minute between sends, counting the one sent at sign-up', async () => {
    const t = setup();
    t.email.markSent('u1');
    t.advance(20_000);
    await expect(t.email.resend()).resolves.toEqual({ status: 'tooSoon', retryAfterMs: RESEND_COOLDOWN_MS - 20_000 });
    expect(t.send).not.toHaveBeenCalled();
    expect(t.email.retryAfterMs('u1')).toBe(RESEND_COOLDOWN_MS - 20_000);

    t.advance(RESEND_COOLDOWN_MS);
    expect(t.email.retryAfterMs('u1')).toBe(0);
    await expect(t.email.resend()).resolves.toMatchObject({ status: 'sent' });
  });

  it('keeps each account’s wait apart', async () => {
    const t = setup();
    await t.email.resend();
    t.switchUser('u2');
    // After switching accounts, the new one shows no countdown and can send at once.
    expect(t.email.retryAfterMs('u2')).toBe(0);
    expect(t.email.retryAfterMs('u1')).toBe(RESEND_COOLDOWN_MS);
    expect(t.email.retryAfterMs(null)).toBe(0);
    await expect(t.email.resend()).resolves.toMatchObject({ status: 'sent' });
  });

  it('sends nothing when the email is already verified', async () => {
    const t = setup({ verified: true });
    await expect(t.email.resend()).resolves.toEqual({ status: 'alreadyVerified' });
    expect(t.send).not.toHaveBeenCalled();
  });

  it('sends nothing when nobody is signed in', async () => {
    const t = setup({ uid: null });
    await expect(t.email.resend()).resolves.toEqual({ status: 'signedOut' });
    expect(t.send).not.toHaveBeenCalled();
  });

  it('tells Firebase’s own limit, offline and other failures apart', async () => {
    const failWith = (code: string) => async () => Promise.reject(Object.assign(new Error(code), { code }));

    const limited = setup({ send: failWith('auth/too-many-requests') });
    await expect(limited.email.resend()).resolves.toEqual({ status: 'tooSoon', retryAfterMs: RESEND_COOLDOWN_MS });

    const offline = setup({ send: failWith('auth/network-request-failed') });
    await expect(offline.email.resend()).resolves.toEqual({ status: 'offline' });
    // A failed send does not start the wait.
    expect(offline.email.retryAfterMs('u1')).toBe(0);

    const other = setup({ send: failWith('auth/internal-error') });
    await expect(other.email.resend()).resolves.toEqual({ status: 'failed' });
  });

  it('treats a failed check of the account as offline', async () => {
    const email = createVerificationEmail({
      currentUser: async () => Promise.reject(Object.assign(new Error('x'), { code: 'auth/network-request-failed' })),
      send: jest.fn(),
      now: () => 0,
    });
    await expect(email.resend()).resolves.toEqual({ status: 'offline' });
  });
});
