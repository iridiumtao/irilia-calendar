import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getIdToken,
  linkWithCredential,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from '@react-native-firebase/auth';
import { clearPersistence, terminate, waitForPendingWrites } from '@react-native-firebase/firestore';

import { clearRemovedCalendars } from '../data/removedCalendars';
import { clearSyncTimes } from '../data/syncTime';
import { connectFirestoreToEmulator, firebaseAuth, firestore } from '../firebase';
import { linkGuestWith } from './linkGuest';
import { clearCacheOnSignOut, hasUnsyncedChanges } from './signOut';
import { signUpWith, type SignUpDeps } from './signUp';
import { createSignUpName } from './signUpName';
import type { AuthUser, SubscribeToAuth } from './useAuthUser';
import { createVerificationEmail, type ResendResult } from './verificationEmail';

const UNSYNCED_CHECK_TIMEOUT_MS = 1500;

type Listener = (user: AuthUser | null) => void;
const profileListeners = new Set<Listener>();
const signUpName = createSignUpName();
const verificationEmail = createVerificationEmail({
  currentUser: async () => {
    const user = firebaseAuth.currentUser;
    if (!user) return null;
    await reload(user);
    const current = firebaseAuth.currentUser ?? user;
    return { uid: current.uid, email: current.email, verified: current.emailVerified };
  },
  send: async () => {
    const user = firebaseAuth.currentUser;
    if (!user) throw new Error('Not signed in');
    await sendEmailVerification(user);
  },
  now: () => Date.now(),
});
// The uid of the latest auth event, so a late sign-up step can tell whether its user is still the
// one signed in.
let latestAuthUid: string | null = null;

function toAuthUser(user: User | null): AuthUser | null {
  const displayName = signUpName.displayNameOf(user);
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName,
    emailVerified: user.emailVerified,
    isGuest: user.isAnonymous,
  };
}

const subscribeToFirebaseAuth: SubscribeToAuth = (listener) => {
  profileListeners.add(listener);
  const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
    latestAuthUid = user?.uid ?? null;
    listener(toAuthUser(user));
  });
  return () => {
    profileListeners.delete(listener);
    unsubscribe();
  };
};

export const subscribeToAuth: SubscribeToAuth = clearCacheOnSignOut(subscribeToFirebaseAuth, {
  terminate: async () => {
    await terminate(firestore);
    connectFirestoreToEmulator();
  },
  clearPersistence: () => clearPersistence(firestore),
  clearSyncTimes: () => {
    clearSyncTimes(firestore.app.name);
    // Without the cache there is nothing left to show read-only (ADR-0008).
    clearRemovedCalendars(firestore.app.name);
  },
  reportError: (error) => console.warn('Clearing the local cache on sign-out failed', error),
});

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(firebaseAuth, email, password);
}

// Uses the app without an account (ADR-0011). Needs a connection the first time. The Anonymous
// provider must be turned on in the Firebase console, or this fails with auth/operation-not-allowed.
export async function signInAsGuest(): Promise<void> {
  await signInAnonymously(firebaseAuth);
}

function reemitUser() {
  const updated = toAuthUser(firebaseAuth.currentUser);
  profileListeners.forEach((listener) => listener(updated));
}

// Sign-up and a guest's new account differ only in how the user gets their email and password.
const signUpDeps = (createUser: SignUpDeps<User>['createUser']): SignUpDeps<User> => ({
  names: signUpName,
  createUser,
  setDisplayName: (user, displayName) => updateProfile(user, { displayName }),
  sendVerification: async (user) => {
    await sendEmailVerification(user);
    verificationEmail.markSent(user.uid);
  },
  isLatestUser: (uid) => latestAuthUid === uid,
  reemitUser,
});

export function signUpWithEmail(name: string, email: string, password: string): Promise<void> {
  const createUser = async (e: string, p: string) =>
    (await createUserWithEmailAndPassword(firebaseAuth, e, p)).user;
  return signUpWith(signUpDeps(createUser), name, email, password);
}

// The guest signed in now gets an email and password, and keeps their uid and calendar. Rejects with
// auth/email-already-in-use when the email has an account; the guest then stays as they were.
export function createAccountForGuest(name: string, email: string, password: string): Promise<void> {
  const link = async (e: string, p: string) => {
    const guest = firebaseAuth.currentUser;
    if (!guest) throw new Error('Not signed in');
    return (await linkWithCredential(guest, EmailAuthProvider.credential(e, p))).user;
  };
  const refreshToken = async (user: User) => {
    await getIdToken(user, true);
  };
  return signUpWith(
    signUpDeps((e, p) => linkGuestWith({ link, refreshToken, reemitUser }, e, p)),
    name,
    email,
    password,
  );
}

export function checkUnsyncedChanges(): Promise<boolean> {
  return hasUnsyncedChanges(() => waitForPendingWrites(firestore), UNSYNCED_CHECK_TIMEOUT_MS);
}

// The cache is cleared by subscribeToAuth once the signed-out state arrives.
export function signOutOfAccount(): Promise<void> {
  return signOut(firebaseAuth);
}

// Before accepting an invite: picks up an email verified since sign-in, and refreshes the sign-in
// token Security Rules read, which otherwise keeps email_verified false for up to an hour. Needs a
// connection; rejects offline.
export async function refreshEmailVerified(): Promise<boolean> {
  const user = firebaseAuth.currentUser;
  if (!user) return false;
  await reload(user);
  const current = firebaseAuth.currentUser ?? user;
  if (current.emailVerified) await getIdToken(current, true);
  // onAuthStateChanged doesn't fire when emailVerified changes; tell the screens either way, so a
  // "verify first" box shows or goes away to match.
  const updated = toAuthUser(current);
  profileListeners.forEach((listener) => listener(updated));
  return current.emailVerified;
}

// Sends the verification link again, at most once a minute per account (counting sign-up's), and not
// when the email is already verified. Show every 'sent' result with a hint to check the spam folder:
// Firebase's mail often lands there. See src/auth/verificationEmail.ts for each result.
export function resendVerification(): Promise<ResendResult> {
  return verificationEmail.resend();
}

// Milliseconds until the account signed in now can send again, for a countdown; 0 when it can now.
// UI: disable the resend button until this is 0 (see src/auth/verificationEmail.ts).
export function verificationRetryAfterMs(): number {
  return verificationEmail.retryAfterMs(firebaseAuth.currentUser?.uid ?? null);
}

// The plain send the invite screen and the invite alert use today: no wait, and every failure looks
// the same. New UI should use resendVerification, and block rapid taps for 60 s.
export async function resendVerificationEmail(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Not signed in');
  await sendEmailVerification(user);
}
