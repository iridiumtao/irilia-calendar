// Turns a guest (Firebase anonymous) account into one with an email and password. The uid stays the
// same, so their calendar does too (ADR-0011). Firebase calls are passed in, so this is tested without it.
export type LinkGuestDeps<U> = {
  link: (email: string, password: string) => Promise<U>;
  refreshToken: (user: U) => Promise<void>;
  // Re-emits the current user to auth listeners: linking keeps the uid, so Firebase's own auth event
  // does not fire and the screens would still show a guest.
  reemitUser: () => void;
};

export async function linkGuestWith<U>(deps: LinkGuestDeps<U>, email: string, password: string): Promise<U> {
  const user = await deps.link(email, password);
  try {
    // Before the screens see the email: they then look for invites, which Security Rules allow only
    // when the sign-in token has it.
    await deps.refreshToken(user);
  } catch (error) {
    // The account exists already, so this must not look like a failed sign-up. The token renews
    // itself within the hour.
    console.warn('Refreshing the sign-in after creating an account failed', error);
  }
  deps.reemitUser();
  return user;
}
