import { getApp } from '@react-native-firebase/app';
import { getAuth } from '@react-native-firebase/auth';
import { getFirestore } from '@react-native-firebase/firestore';

// Expo config plugins configure the default Firebase app on iOS and Android.
const app = getApp();

export const firebaseAuth = getAuth(app);
export const firestore = getFirestore(app);
