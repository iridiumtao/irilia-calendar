// Signing in with Apple or Google (ADR-0015), for a new account, a returning one, or a guest who
// wants to keep their calendar. Firebase calls are passed in, so this is tested without it.

export type Identity<C> = {
  credential: C; // what Firebase signs in or links with
  name: string | null;
};

// Resolves false when the person closed the Apple or Google window; nothing changed then.
export type SocialAction = () => Promise<boolean>;

// The ways offered on this phone; a missing one has no button.
export type SocialActions = { apple?: SocialAction; google?: SocialAction };

export type SocialSignInDeps<C, U> = {
  enter: (credential: C) => Promise<U>; // signs in, or links to the guest signed in now
  setDisplayName: (user: U, name: string) => Promise<void>;
  // Whether the latest auth event is this user, i.e. they are still the one signed in.
  isLatestUser: (uid: string) => boolean;
  // Re-emits the current user to auth listeners; auth state does not change on profile updates.
  reemitUser: () => void;
};

const codeOf = (error: unknown) => (error as { code?: unknown } | null | undefined)?.code;

export async function continueWithIdentity<C, U extends { uid: string; displayName: string | null }>(
  deps: SocialSignInDeps<C, U>,
  ask: () => Promise<Identity<C> | null>,
): Promise<boolean> {
  const identity = await ask();
  if (!identity) return false;

  let user: U;
  try {
    user = await deps.enter(identity.credential);
  } catch (error) {
    // The message for this code is about a wrong email or password, which nobody typed here.
    if (codeOf(error) === 'auth/invalid-credential') {
      console.warn('Firebase refused the Apple or Google sign-in', error);
      throw new Error('Firebase refused the Apple or Google sign-in');
    }
    throw error;
  }

  // Linking a guest does not copy the name to the account. Signed in by now, so a failure here must
  // not look like a failed sign-in; the calendar then shows the default name.
  if (!user.displayName && identity.name) {
    try {
      await deps.setDisplayName(user, identity.name);
      if (deps.isLatestUser(user.uid)) deps.reemitUser();
    } catch (error) {
      console.warn('Setting the display name failed', error);
    }
  }
  return true;
}

// "Hide My Email" gives the account a forwarding address the person never sees, so it is no use
// asking others to invite it; they join with an invite code instead (ADR-0010).
export const isHiddenEmail = (email: string | null) =>
  !!email?.toLowerCase().endsWith('@privaterelay.appleid.com');
