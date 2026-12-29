import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, StyleSheet, Text, View } from 'react-native';

import {
  checkUnsyncedChanges,
  signInWithEmail,
  signOutOfAccount,
  signUpWithEmail,
  subscribeToAuth,
} from './src/auth/firebaseAuthService';
import { SignInScreen } from './src/auth/SignInScreen';
import { SignOutButton } from './src/auth/SignOutButton';
import { useAuthUser, type AuthUser } from './src/auth/useAuthUser';
import { useMyCalendar } from './src/calendar/useMyCalendar';
import { firestoreCalendarDeps } from './src/data/calendars';
import { firebaseReady, firestore } from './src/firebase';

const calendarDeps = firestoreCalendarDeps(firestore);

// TEMPORARY TEST UI: the loading view, sign-in screen and placeholder home are
// only for testing auth on a device. The UI teammate owns the real screens;
// keep the gates when replacing them: wait for firebaseReady, then the auth
// gate (useAuthUser + subscribeToAuth), then the calendar gate (useMyCalendar
// + firestoreCalendarDeps).
export default function App() {
  // Only the local emulator mode has to wait here (see src/firebase.ts).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    firebaseReady.then(
      () => setReady(true),
      (error: unknown) => console.warn('Starting Firebase failed', error),
    );
  }, []);

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  return <AuthGate />;
}

function AuthGate() {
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
      {auth.status === 'signedIn' && <Home user={auth.user} />}
    </>
  );
}

// Placeholder home (test only) until the real calendar screen lands.
function Home({ user }: { user: AuthUser }) {
  const calendar = useMyCalendar(calendarDeps, user);

  return (
    <View style={styles.center}>
      <Text accessibilityRole="header" style={styles.title}>
        {user.displayName ?? user.email}
      </Text>
      {calendar.status === 'loading' && (
        <>
          <ActivityIndicator />
          <Text style={styles.note}>正在準備你的行事曆…</Text>
        </>
      )}
      {calendar.status === 'ready' && <Text style={styles.note}>行事曆已就緒</Text>}
      {calendar.status === 'error' && (
        <>
          <Text style={styles.note}>行事曆沒有準備好，請再試一次。</Text>
          <Button title="再試一次" onPress={calendar.retry} />
        </>
      )}
      {/* Kept on every state, so a phone stuck offline with an empty cache can still sign out. */}
      <SignOutButton checkUnsyncedChanges={checkUnsyncedChanges} signOut={signOutOfAccount} />
    </View>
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
  note: { color: '#444', fontSize: 16, textAlign: 'center' },
});
