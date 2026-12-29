import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import {
  checkUnsyncedChanges,
  signInWithEmail,
  signOutOfAccount,
  signUpWithEmail,
  subscribeToAuth,
} from './src/auth/firebaseAuthService';
import { SignInScreen } from './src/auth/SignInScreen';
import { SignOutButton } from './src/auth/SignOutButton';
import { useAuthUser } from './src/auth/useAuthUser';

// TEMPORARY TEST UI: the loading view, sign-in screen and placeholder home are
// only for testing auth on a device. The UI teammate owns the real screens;
// keep the auth gate logic (useAuthUser + subscribeToAuth) when replacing them.
export default function App() {
  const auth = useAuthUser(subscribeToAuth);

  return (
    <>
      <StatusBar style="dark" />
      {auth.status === 'loading' && (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      )}
      {auth.status === 'signedOut' && (
        <SignInScreen signIn={signInWithEmail} signUp={signUpWithEmail} />
      )}
      {auth.status === 'signedIn' && (
        // Placeholder home (test only) until the real calendar screen lands.
        <View style={styles.center}>
          <Text accessibilityRole="header" style={styles.title}>
            {auth.user.displayName ?? auth.user.email}
          </Text>
          <SignOutButton checkUnsyncedChanges={checkUnsyncedChanges} signOut={signOutOfAccount} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 24,
    backgroundColor: '#fff',
  },
  title: { color: '#111', fontSize: 24, fontWeight: '600', textAlign: 'center' },
});
