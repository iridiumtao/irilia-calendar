import { useEffect, useState } from 'react';

export type AuthUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  // As Firebase last read it. A link opened in the mail app counts only after refreshEmailVerified.
  emailVerified: boolean;
};

export type AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: AuthUser };

export type SubscribeToAuth = (listener: (user: AuthUser | null) => void) => () => void;

export function useAuthUser(subscribe: SubscribeToAuth): AuthState {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  useEffect(
    () =>
      subscribe((user) =>
        setState(
          user
            ? {
                status: 'signedIn',
                user: {
                  uid: user.uid,
                  email: user.email,
                  displayName: user.displayName,
                  emailVerified: user.emailVerified,
                },
              }
            : { status: 'signedOut' },
        ),
      ),
    [subscribe],
  );

  return state;
}
