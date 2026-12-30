// Must come first: points Firebase at the local emulators in development when asked.
import './src/ui/devEmulators';

import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  checkUnsyncedChanges,
  signInWithEmail,
  signOutOfAccount,
  signUpWithEmail,
  subscribeToAuth,
} from './src/auth/firebaseAuthService';
import { useAuthUser, type AuthUser } from './src/auth/useAuthUser';
import { MainScreen } from './src/ui/MainScreen';
import { CalendarErrorScreen, CalendarLoadingScreen } from './src/ui/screens/CalendarGateScreens';
import { SignInScreen } from './src/ui/screens/SignInScreen';
import { colors, fontFiles } from './src/ui/theme';
import { useSignOut } from './src/ui/useSignOut';
import { useTestCalendar } from './src/ui/useTestCalendar';

const signOutDeps = { checkUnsyncedChanges, signOut: signOutOfAccount };

// Two gates: who is signed in (useAuthUser), then which calendar is theirs (useMyCalendar).
export default function App() {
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
  // TEMPORARY: replace with useMyCalendar(calendarDeps, user) once src/calendar is merged.
  const calendar = useTestCalendar();
  const { signOut, busy } = useSignOut(signOutDeps);

  if (calendar.status === 'loading') return <CalendarLoadingScreen onSignOut={signOut} signingOut={busy} />;
  if (calendar.status === 'error') {
    return <CalendarErrorScreen onRetry={calendar.retry} onSignOut={signOut} signingOut={busy} />;
  }

  return <MainScreen user={user} calendarId={calendar.calendarId} onSignOut={signOut} />;
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: colors.page },
});
