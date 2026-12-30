import { getApp, getApps, initializeApp } from '@react-native-firebase/app';
import { connectAuthEmulator, getAuth } from '@react-native-firebase/auth';
import { connectFirestoreEmulator, getFirestore } from '@react-native-firebase/firestore';
import { Platform } from 'react-native';

// Local testing only: `npm run emulators`, then start Metro with EXPO_PUBLIC_FIREBASE_EMULATOR=1
// (`npm run start:emulator`). __DEV__ keeps release builds off the emulators even if the variable
// is set when bundling. 127.0.0.1 is the computer only from an iOS simulator; Android devices and
// emulators reach it through `adb reverse` (see dev/seed.mjs).
const USE_EMULATORS = __DEV__ && process.env.EXPO_PUBLIC_FIREBASE_EMULATOR === '1';

// In emulator mode the app runs on its own Firebase app for a demo project, as the Phase 0 harness
// does: the same project id as `npm run emulators`, so rule changes the CLI reloads apply, and its
// own sign-in state and offline cache, kept apart from production. Must match the root
// firebase.json and the --project in package.json.
const EMULATOR_APP = 'emulator';
const EMULATOR_PROJECT = 'demo-irilia-dev';
// On Android, React Native Firebase rewrites 127.0.0.1 and localhost to 10.0.2.2, which only the
// Android emulator can reach, so Android uses ip6-localhost (::1), which `adb reverse` serves on
// phones and emulators alike. ([::1] itself is refused by the Auth emulator URL check.)
const EMULATOR_HOST = Platform.OS === 'android' ? 'ip6-localhost' : '127.0.0.1';
const DEMO_OPTIONS = {
  apiKey: 'AIzaSyFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
  appId: '1:123456789012:ios:abcdef0123456789',
  projectId: EMULATOR_PROJECT,
  messagingSenderId: '123456789012',
  storageBucket: `${EMULATOR_PROJECT}.appspot.com`,
  databaseURL: `https://${EMULATOR_PROJECT}.firebaseio.com`,
};

// A fast refresh evaluates this module again; the app and its emulator settings then already exist.
const alreadyCreated = getApps().some((a) => a.name === EMULATOR_APP);
const created = USE_EMULATORS && !alreadyCreated ? initializeApp(DEMO_OPTIONS, EMULATOR_APP) : null;

// Expo config plugins configure the default Firebase app on iOS and Android.
const app = USE_EMULATORS ? getApp(EMULATOR_APP) : getApp();

export const firebaseAuth = getAuth(app);
export const firestore = getFirestore(app);

// Firestore forgets the emulator after terminate(), which sign-out uses to clear the cache, so this
// runs again after each terminate.
export function connectFirestoreToEmulator(): void {
  if (USE_EMULATORS) connectFirestoreEmulator(firestore, EMULATOR_HOST, 8480);
}

// Resolves once Firebase can be used. The default app is ready at launch; the emulator app is
// created at runtime, so nothing may call Auth or Firestore before this resolves.
export const firebaseReady: Promise<void> = created
  ? created.then(() => {
      connectAuthEmulator(firebaseAuth, `http://${EMULATOR_HOST}:9499`);
      connectFirestoreToEmulator();
    })
  : Promise.resolve();
