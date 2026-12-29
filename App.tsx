import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  checkUnsyncedChanges,
  signInWithEmail,
  signOutOfAccount,
  signUpWithEmail,
  subscribeToAuth,
} from './src/auth/firebaseAuthService';
import { useAuthUser, type AuthUser } from './src/auth/useAuthUser';
import { Button } from './src/ui/components/Button';
import { t } from './src/ui/i18n';
import { CalendarErrorScreen, CalendarLoadingScreen } from './src/ui/screens/CalendarGateScreens';
import { SignInScreen } from './src/ui/screens/SignInScreen';
import { colors, fontFiles, fonts } from './src/ui/theme';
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

  // Placeholder until the calendar screen lands (next step).
  return (
    <View style={[styles.blank, styles.center]}>
      <Text accessibilityRole="header" style={styles.title}>
        {user.displayName ?? user.email}
      </Text>
      <Text style={styles.line}>{calendar.calendarId}</Text>
      <Button label={t('signOut')} variant="text" onPress={signOut} busy={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: colors.page },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  title: { fontFamily: fonts.displayBold, fontSize: 28, color: colors.ink, textAlign: 'center' },
  line: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft },
});
