type NamedUser = { email: string | null; displayName: string | null };

// Holds the name typed on the sign-up form for the account being created, until Auth has it.
// The auth listener can fire before updateProfile finishes, and updateProfile can fail; meanwhile
// the app, and the calendar created on first sign-in, use this name. It is kept only in memory:
// after a restart without a display name the app falls back to a default name.
export function createSignUpName() {
  let pending: { email: string; name: string } | null = null;

  return {
    // Call before creating the account, so the first auth event already has the name.
    remember(email: string, name: string) {
      pending = { email: email.toLowerCase(), name };
    },
    // Call when the sign-up fails, or once Auth has the display name.
    forget() {
      pending = null;
    },
    // Auth's own display name, else the form name if this is the account being signed up.
    // Signing out or another account forgets the form name.
    displayNameOf(user: NamedUser | null): string | null {
      if (user?.displayName) return user.displayName;
      if (pending && user?.email?.toLowerCase() === pending.email) return pending.name;
      pending = null;
      return null;
    },
  };
}
