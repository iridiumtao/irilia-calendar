type NamedUser = { email: string | null; displayName: string | null };

// Holds the name typed on the sign-up form for the account being created, until Auth has it.
// The auth listener can fire before updateProfile finishes, and updateProfile can fail; meanwhile
// the app, and the calendar created on first sign-in, use this name. It is kept only in memory:
// after a restart without a display name the app falls back to a default name.
//
// Only the sign-up that remembered a name can forget it, so a late callback from an earlier
// sign-up never clears the name of the one in progress.
export function createSignUpName() {
  let pending: { token: symbol; email: string; name: string } | null = null;

  return {
    // Call before creating the account, so the first auth event already has the name.
    remember(email: string, name: string): symbol {
      const token = Symbol('sign-up');
      pending = { token, email: email.toLowerCase(), name };
      return token;
    },
    // Call with the token from remember when the sign-up fails, or once Auth has the name.
    forget(token: symbol) {
      if (pending?.token === token) pending = null;
    },
    // Auth's own display name, else the form name if this is the account being signed up.
    displayNameOf(user: NamedUser | null): string | null {
      if (user?.displayName) return user.displayName;
      if (pending && user?.email?.toLowerCase() === pending.email) return pending.name;
      return null;
    },
  };
}
