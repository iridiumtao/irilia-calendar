import { Platform } from 'react-native';
import { connectAuthEmulator } from '@react-native-firebase/auth';
import { connectFirestoreEmulator } from '@react-native-firebase/firestore';

import { firebaseAuth, firestore } from '../firebase';

// Development only: with EXPO_PUBLIC_USE_EMULATORS=1, talk to the emulators that
// `npm run dev:emulators` starts and seeds. Must run before any Auth or Firestore call.
if (__DEV__ && process.env.EXPO_PUBLIC_USE_EMULATORS === '1') {
  // React Native Firebase rewrites 127.0.0.1 and localhost to 10.0.2.2 on Android, which only the
  // Android emulator has. ip6-localhost (::1) is left alone and reaches the computer through
  // `adb reverse`, on a phone over USB and on the emulator alike.
  const host = Platform.OS === 'android' ? 'ip6-localhost' : '127.0.0.1';
  const useFirestoreEmulator = () => connectFirestoreEmulator(firestore, host, 8080);
  connectAuthEmulator(firebaseAuth, `http://${host}:9099`);
  useFirestoreEmulator();

  // Signing out terminates Firestore and clears its cache (src/auth/signOut.ts). On Android,
  // terminate also forgets the emulator, so the next instance would reach the real project.
  // Point it back once the cache is cleared; clearPersistence needs the stopped instance.
  const internal = firestore as unknown as { clearPersistence: () => Promise<void> };
  const clearPersistence = internal.clearPersistence.bind(firestore);
  internal.clearPersistence = async () => {
    try {
      await clearPersistence();
    } finally {
      useFirestoreEmulator();
    }
  };
}
