// Sending the email-verification link again (ADR-0004: inviting and accepting need a verified
// email). No Firebase here; firebaseAuthService.ts passes the calls in, so this is tested without it.
//
// Firebase's verification mail often lands in spam. Every 'sent' result should be shown with a hint
// to check the spam folder too, naming the address it went to.
//
// UI: BLOCK RAPID TAPS ON EVERY "SEND THE LINK AGAIN" BUTTON. Disable it while a send is in flight
// and for RESEND_COOLDOWN_MS (60 s) after a 'sent' or 'tooSoon', showing a countdown from
// retryAfterMs. When a screen opens, read retryAfterMs(signed-in uid) so the button starts disabled
// if the last send (sign-up's counts) was under a minute ago. resend() refuses early sends anyway,
// but a button that looks tappable and then says "too soon" is worse than one that waits visibly.

// One minute between sends, counting the one sign-up sends. Firebase also limits resends on its side
// (auth/too-many-requests); waiting here keeps users from hitting that limit by tapping again.
export const RESEND_COOLDOWN_MS = 60_000;

export type ResendResult =
  | { status: 'sent'; email: string; retryAfterMs: number } // show: check inbox and spam at `email`
  | { status: 'alreadyVerified' } // nothing to send; refresh the sign-in and go on
  | { status: 'tooSoon'; retryAfterMs: number } // ask to wait, e.g. a countdown on the button
  | { status: 'offline' }
  | { status: 'signedOut' }
  | { status: 'failed' };

export type VerificationEmailDeps = {
  // The signed-in user, re-read from the server so a link opened meanwhile counts; null when signed out.
  currentUser: () => Promise<{ uid: string; email: string | null; verified: boolean } | null>;
  send: () => Promise<void>; // sends the link to the signed-in user
  now: () => number;
};

const codeOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error ? (error as { code: unknown }).code : undefined;

export function createVerificationEmail(deps: VerificationEmailDeps) {
  const sentAt = new Map<string, number>(); // by uid, so one account's wait does not hold up another

  const waitFor = (uid: string | null) => {
    const at = uid ? sentAt.get(uid) : undefined;
    return at === undefined ? 0 : Math.max(0, at + RESEND_COOLDOWN_MS - deps.now());
  };

  return {
    // Sign-up sends the first link itself; record it so the wait counts from then.
    markSent(uid: string) {
      sentAt.set(uid, deps.now());
    },

    // How long until this account can send again; 0 when it can now, or when nobody is signed in.
    // Pass the uid signed in now, so another account's wait never shows after switching accounts.
    retryAfterMs(uid: string | null): number {
      return waitFor(uid);
    },

    async resend(): Promise<ResendResult> {
      let user;
      try {
        user = await deps.currentUser();
      } catch (error) {
        return codeOf(error) === 'auth/network-request-failed' ? { status: 'offline' } : { status: 'failed' };
      }
      if (!user) return { status: 'signedOut' };
      if (user.verified) return { status: 'alreadyVerified' };

      const wait = waitFor(user.uid);
      if (wait > 0) return { status: 'tooSoon', retryAfterMs: wait };

      try {
        await deps.send();
      } catch (error) {
        const code = codeOf(error);
        if (code === 'auth/too-many-requests') {
          sentAt.set(user.uid, deps.now()); // Firebase says wait; wait the same minute here
          return { status: 'tooSoon', retryAfterMs: RESEND_COOLDOWN_MS };
        }
        return code === 'auth/network-request-failed' ? { status: 'offline' } : { status: 'failed' };
      }
      sentAt.set(user.uid, deps.now());
      return { status: 'sent', email: user.email ?? '', retryAfterMs: RESEND_COOLDOWN_MS };
    },
  };
}
