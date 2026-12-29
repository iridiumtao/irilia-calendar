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

import { connectFirestoreToEmulator, firebaseAuth, firestore } from '../firebase';
import { clearCacheOnSignOut, hasUnsyncedChanges } from './signOut';
import { createSignUpName } from './signUpName';
import type { AuthUser, SubscribeToAuth } from './useAuthUser';

const UNSYNCED_CHECK_TIMEOUT_MS = 1500;

type Listener = (user: AuthUser | null) => void;
const profileListeners = new Set<Listener>();
const signUpName = createSignUpName();

function toAuthUser(user: User | null): AuthUser | null {
  const displayName = signUpName.displayNameOf(user);
  return user ? { uid: user.uid, email: user.email, displayName } : null;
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
  terminate: async () => {
    await terminate(firestore);
    connectFirestoreToEmulator();
  },
  clearPersistence: () => clearPersistence(firestore),
  reportError: (error) => console.warn('Clearing the local cache on sign-out failed', error),
});

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(firebaseAuth, email, password);
}

export async function signUpWithEmail(name: string, email: string, password: string): Promise<void> {
  // Remembered first: the auth listener may fire before createUser resolves, and the calendar
  // created on first sign-in needs the name.
  signUpName.remember(email, name);
  let user: User;
  try {
    ({ user } = await createUserWithEmailAndPassword(firebaseAuth, email, password));
  } catch (error) {
    signUpName.forget();
    throw error;
  }
  // After this point the auth listener has already left the sign-in screen,
  // so later failures cannot be shown there; they must not stop the next step.
  try {
    await updateProfile(user, { displayName: name });
    signUpName.forget();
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
