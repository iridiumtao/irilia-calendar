// Sending an invite needs a verified email (Security Rules check the sign-in token). The token keeps
// email_verified false for up to an hour after the user opens the verification link, so refresh it
// first, as accepting does; otherwise only signing out and in again would let the invite through.
export type SendInviteResult = 'sent' | 'notVerified' | 'failed';

export async function sendInvite(deps: {
  ensureVerifiedEmail: () => Promise<boolean>; // refreshEmailVerified in src/auth/firebaseAuthService.ts
  invite: () => Promise<void>;
}): Promise<SendInviteResult> {
  try {
    if (!(await deps.ensureVerifiedEmail())) return 'notVerified';
    await deps.invite();
    return 'sent';
  } catch {
    return 'failed';
  }
}
