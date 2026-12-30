import {
  createUserWithEmailAndPassword,
  getIdToken,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from '@react-native-firebase/auth';
import { clearPersistence, terminate, waitForPendingWrites } from '@react-native-firebase/firestore';

import { clearSyncTimes } from '../data/syncTime';
import { connectFirestoreToEmulator, firebaseAuth, firestore } from '../firebase';
import { clearCacheOnSignOut, hasUnsyncedChanges } from './signOut';
import { signUpWith } from './signUp';
import { createSignUpName } from './signUpName';
import type { AuthUser, SubscribeToAuth } from './useAuthUser';

const UNSYNCED_CHECK_TIMEOUT_MS = 1500;

type Listener = (user: AuthUser | null) => void;
const profileListeners = new Set<Listener>();
const signUpName = createSignUpName();
// The uid of the latest auth event, so a late sign-up step can tell whether its user is still the
// one signed in.
let latestAuthUid: string | null = null;

function toAuthUser(user: User | null): AuthUser | null {
  const displayName = signUpName.displayNameOf(user);
  return user ? { uid: user.uid, email: user.email, displayName } : null;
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
  clearSyncTimes: () => clearSyncTimes(firestore.app.name),
  reportError: (error) => console.warn('Clearing the local cache on sign-out failed', error),
});

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(firebaseAuth, email, password);
}

export function signUpWithEmail(name: string, email: string, password: string): Promise<void> {
  return signUpWith(
    {
      names: signUpName,
      createUser: async (e, p) => (await createUserWithEmailAndPassword(firebaseAuth, e, p)).user,
      setDisplayName: (user, displayName) => updateProfile(user, { displayName }),
      sendVerification: (user) => sendEmailVerification(user),
      isLatestUser: (uid) => latestAuthUid === uid,
      reemitUser: () => {
        const updated = toAuthUser(firebaseAuth.currentUser);
        profileListeners.forEach((listener) => listener(updated));
      },
    },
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
  if (!current.emailVerified) return false;
  await getIdToken(current, true);
  return true;
}

// From the invite screen, when accepting was refused because the email is not verified yet. Sign-up
// sends the first link; this sends another.
export async function resendVerificationEmail(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Not signed in');
  await sendEmailVerification(user);
}
