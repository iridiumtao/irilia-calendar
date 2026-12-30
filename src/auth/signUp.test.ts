import { signUpWith, type SignUpDeps } from './signUp';
import { createSignUpName } from './signUpName';

type FakeUser = { uid: string; email: string; displayName: string | null };

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup() {
  const names = createSignUpName();
  const profileCalls: Record<string, ReturnType<typeof deferred>> = {};
  let latestUid: string | null = null;
  const deps: SignUpDeps<FakeUser> = {
    names,
    createUser: jest.fn(async (email: string) => {
      const user = { uid: email.split('@')[0], email, displayName: null };
      latestUid = user.uid;
      return user;
    }),
    setDisplayName: jest.fn((user: FakeUser) => {
      profileCalls[user.uid] = deferred();
      return profileCalls[user.uid].promise;
    }),
    sendVerification: jest.fn(async () => {}),
    isLatestUser: (uid) => uid === latestUid,
    reemitUser: jest.fn(),
  };
  const flush = () => new Promise((r) => setImmediate(r));
  return { deps, names, profileCalls, flush, signOut: () => (latestUid = null) };
}

const named = (email: string) => ({ email, displayName: null });

describe('signUpWith', () => {
  test('the form name is available as soon as the account exists, and Auth takes over', async () => {
    const t = setup();
    const done = signUpWith(t.deps, 'Alex', 'a@example.com', 'secret1');
    await t.flush();
    expect(t.names.displayNameOf(named('a@example.com'))).toBe('Alex');

    t.profileCalls.a.resolve();
    await done;
    expect(t.deps.reemitUser).toHaveBeenCalledTimes(1);
    expect(t.names.displayNameOf(named('a@example.com'))).toBeNull();
    expect(t.deps.sendVerification).toHaveBeenCalled();
  });

  test('a failed sign-up forgets the name', async () => {
    const t = setup();
    (t.deps.createUser as jest.Mock).mockRejectedValueOnce(new Error('auth/email-already-in-use'));
    await expect(signUpWith(t.deps, 'Alex', 'a@example.com', 'secret1')).rejects.toThrow();
    expect(t.names.displayNameOf(named('a@example.com'))).toBeNull();
  });

  test("a late profile update from a previous account neither clears the next sign-up's name nor brings the old user back", async () => {
    const t = setup();
    const first = signUpWith(t.deps, 'Alex', 'a@example.com', 'secret1');
    await t.flush();

    // A signs out and B starts signing up before A's profile update finishes.
    t.signOut();
    const second = signUpWith(t.deps, 'Bo', 'b@example.com', 'secret2');
    await t.flush();

    t.profileCalls.a.resolve();
    await first;
    expect(t.names.displayNameOf(named('b@example.com'))).toBe('Bo');
    expect(t.deps.reemitUser).not.toHaveBeenCalled();
    // The native call sends to whoever is signed in now, which would be B.
    expect(t.deps.sendVerification).not.toHaveBeenCalled();

    t.profileCalls.b.resolve();
    await second;
    expect(t.deps.reemitUser).toHaveBeenCalledTimes(1);
  });

  test('when the profile update fails, the form name stays for this account', async () => {
    const t = setup();
    const done = signUpWith(t.deps, 'Alex', 'a@example.com', 'secret1');
    await t.flush();
    t.profileCalls.a.reject(new Error('network'));
    await done;
    expect(t.names.displayNameOf(named('a@example.com'))).toBe('Alex');
    expect(t.deps.sendVerification).toHaveBeenCalled();
  });
});
