import { getApp } from '@react-native-firebase/app';
import { connectAuthEmulator, getAuth } from '@react-native-firebase/auth';
import { connectFirestoreEmulator, getFirestore } from '@react-native-firebase/firestore';

// Expo config plugins configure the default Firebase app on iOS and Android.
const app = getApp();

export const firebaseAuth = getAuth(app);
export const firestore = getFirestore(app);

// Local testing only: `npm run emulators`, then start Metro with EXPO_PUBLIC_FIREBASE_EMULATOR=1
// (`npm run start:emulator`). Ports match the root firebase.json. __DEV__ keeps release builds off
// the emulators even if the variable is set when bundling.
// Both modes share the app's offline cache and write queue, so sign out before switching modes in
// either direction, and use it only on simulators (127.0.0.1 is the Mac only from a simulator).
const USE_EMULATORS = __DEV__ && process.env.EXPO_PUBLIC_FIREBASE_EMULATOR === '1';
const EMULATOR_HOST = '127.0.0.1';

// Firestore forgets the emulator after terminate(), which sign-out uses to clear the cache, so this
// runs again after each terminate.
export function connectFirestoreToEmulator(): void {
  if (USE_EMULATORS) connectFirestoreEmulator(firestore, EMULATOR_HOST, 8480);
}

if (USE_EMULATORS) {
  connectAuthEmulator(firebaseAuth, `http://${EMULATOR_HOST}:9499`);
  connectFirestoreToEmulator();
}
