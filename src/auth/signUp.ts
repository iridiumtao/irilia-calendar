import type { createSignUpName } from './signUpName';

type SignUpUser = { uid: string };

// Firebase calls the sign-up needs, passed in so the flow can be tested without Firebase.
export type SignUpDeps<U extends SignUpUser> = {
  names: ReturnType<typeof createSignUpName>;
  createUser: (email: string, password: string) => Promise<U>;
  setDisplayName: (user: U, name: string) => Promise<void>;
  sendVerification: (user: U) => Promise<void>;
  // Whether the latest auth event is this user, i.e. they are still the one signed in.
  isLatestUser: (uid: string) => boolean;
  // Re-emits the current user to auth listeners; auth state does not change on profile updates.
  reemitUser: () => void;
};

export async function signUpWith<U extends SignUpUser>(
  deps: SignUpDeps<U>,
  name: string,
  email: string,
  password: string,
): Promise<void> {
  // Remembered first: the auth listener may fire before createUser resolves, and the calendar
  // created on first sign-in needs the name.
  const token = deps.names.remember(email, name);
  let user: U;
  try {
    user = await deps.createUser(email, password);
  } catch (error) {
    deps.names.forget(token);
    throw error;
  }
  // After this point the auth listener has already left the sign-in screen,
  // so later failures cannot be shown there; they must not stop the next step.
  try {
    await deps.setDisplayName(user, name);
    deps.names.forget(token);
    // Someone else may have signed in meanwhile; do not bring this account back on screen.
    if (deps.isLatestUser(user.uid)) deps.reemitUser();
  } catch (error) {
    console.warn('Setting the display name failed', error);
  }
  // Accepting an invite later requires a verified email (ADR-0004). The native call sends to whoever
  // is signed in now, so skip it if that is no longer this account; that user can sign in again
  // and ask for a new email (accepted gap: rare, and there is no resend button yet).
  if (!deps.isLatestUser(user.uid)) return;
  deps.sendVerification(user).catch((error: unknown) => {
    console.warn('Sending the verification email failed', error);
  });
}
