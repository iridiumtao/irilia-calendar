import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from '@react-native-firebase/auth';
import { clearPersistence, terminate, waitForPendingWrites } from '@react-native-firebase/firestore';

import { clearSyncTimes } from '../data/syncTime';
import { firebaseAuth, firestore } from '../firebase';
import { clearCacheOnSignOut, hasUnsyncedChanges } from './signOut';
import type { AuthUser, SubscribeToAuth } from './useAuthUser';

const UNSYNCED_CHECK_TIMEOUT_MS = 1500;

type Listener = (user: AuthUser | null) => void;
const profileListeners = new Set<Listener>();

function toAuthUser(user: User | null): AuthUser | null {
  return user ? { uid: user.uid, email: user.email, displayName: user.displayName } : null;
}

const subscribeToFirebaseAuth: SubscribeToAuth = (listener) => {
  profileListeners.add(listener);
  const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => listener(toAuthUser(user)));
  return () => {
    profileListeners.delete(listener);
    unsubscribe();
  };
};

export const subscribeToAuth: SubscribeToAuth = clearCacheOnSignOut(subscribeToFirebaseAuth, {
  terminate: () => terminate(firestore),
  clearPersistence: () => clearPersistence(firestore),
  clearSyncTimes: () => clearSyncTimes(firestore.app.name),
  reportError: (error) => console.warn('Clearing the local cache on sign-out failed', error),
});

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(firebaseAuth, email, password);
}

export async function signUpWithEmail(name: string, email: string, password: string): Promise<void> {
  // After this resolves the auth listener has already left the sign-in screen,
  // so later failures cannot be shown there; they must not stop the next step.
  const { user } = await createUserWithEmailAndPassword(firebaseAuth, email, password);
  try {
    await updateProfile(user, { displayName: name });
    // Auth state changes do not fire for profile updates, so re-emit the user.
    const updated = toAuthUser(firebaseAuth.currentUser);
    profileListeners.forEach((listener) => listener(updated));
  } catch (error) {
    console.warn('Setting the display name failed', error);
  }
  // Accepting an invite later requires a verified email (ADR-0004).
  sendEmailVerification(user).catch((error: unknown) => {
    console.warn('Sending the verification email failed', error);
  });
}

export function checkUnsyncedChanges(): Promise<boolean> {
  return hasUnsyncedChanges(() => waitForPendingWrites(firestore), UNSYNCED_CHECK_TIMEOUT_MS);
}

// The cache is cleared by subscribeToAuth once the signed-out state arrives.
export function signOutOfAccount(): Promise<void> {
  return signOut(firebaseAuth);
}
