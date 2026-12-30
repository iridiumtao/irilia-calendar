import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  checkUnsyncedChanges,
  refreshEmailVerified,
  resendVerificationEmail,
  signInWithEmail,
  signOutOfAccount,
  signUpWithEmail,
  subscribeToAuth,
} from './src/auth/firebaseAuthService';
import { useAuthUser, type AuthUser } from './src/auth/useAuthUser';
import { useMyCalendar } from './src/calendar/useMyCalendar';
import { firestoreCalendarDeps } from './src/data/calendars';
import { firebaseReady, firestore } from './src/firebase';
import { MainScreen } from './src/ui/MainScreen';
import { CalendarErrorScreen, CalendarLoadingScreen, InviteScreen } from './src/ui/screens/CalendarGateScreens';
import { SignInScreen } from './src/ui/screens/SignInScreen';
import { colors, fontFiles } from './src/ui/theme';
import { useSignOut } from './src/ui/useSignOut';

const signOutDeps = { checkUnsyncedChanges, signOut: signOutOfAccount };
const calendarDeps = firestoreCalendarDeps(firestore, refreshEmailVerified);

// Two gates, once Firebase has started: who is signed in (useAuthUser), then which calendar is
// theirs (useMyCalendar).
export default function App() {
  // Only the local emulator mode has to wait for Firebase (see src/firebase.ts).
  const [firebaseStarted, setFirebaseStarted] = useState(false);
  useEffect(() => {
    firebaseReady.then(
      () => setFirebaseStarted(true),
      (error: unknown) => console.warn('Starting Firebase failed', error),
    );
  }, []);

  return firebaseStarted ? <Gates /> : <View style={styles.blank} />;
}

function Gates() {
  // Fonts are bundled files, so this takes a moment; a failure falls back to system fonts.
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const auth = useAuthUser(subscribeToAuth);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {!fontsLoaded && !fontError ? (
        <View style={styles.blank} />
      ) : auth.status === 'loading' ? (
        <View style={styles.blank} />
      ) : auth.status === 'signedOut' ? (
        <SignInScreen signIn={signInWithEmail} signUp={signUpWithEmail} />
      ) : (
        // Keyed by uid so nothing from one account's screens survives into the next.
        <SignedIn key={auth.user.uid} user={auth.user} />
      )}
    </SafeAreaProvider>
  );
}

function SignedIn({ user }: { user: AuthUser }) {
  const calendar = useMyCalendar(calendarDeps, user);
  const { signOut, busy } = useSignOut(signOutDeps);

  if (calendar.status === 'loading') return <CalendarLoadingScreen onSignOut={signOut} signingOut={busy} />;
  if (calendar.status === 'error') {
    return <CalendarErrorScreen onRetry={calendar.retry} onSignOut={signOut} signingOut={busy} />;
  }
  if (calendar.status === 'removed') {
    // TODO(UI): placeholder so a removed calendar never opens as if nothing happened. Replace with
    // the read-only view (readRemovedCalendar) and the one-time notice (useRemovedCalendars), with a
    // button that calls calendar.moveOn (ADR-0004 被移出之後).
    return <CalendarErrorScreen onRetry={calendar.moveOn} onSignOut={signOut} signingOut={busy} />;
  }
  if (calendar.status === 'invited') {
    return (
      <InviteScreen
        email={user.email}
        invites={calendar.invites}
        onAccept={calendar.accept}
        onStartOwnCalendar={calendar.startOwnCalendar}
        // TODO(UI): switch to resendVerification() and disable the button for 60 s after each send,
        // with a countdown from verificationRetryAfterMs() (src/auth/verificationEmail.ts).
        onResendVerification={resendVerificationEmail}
        onSignOut={signOut}
        signingOut={busy}
      />
    );
  }

  return <MainScreen user={user} calendarId={calendar.calendarId} onSignOut={signOut} />;
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: colors.page },
});
