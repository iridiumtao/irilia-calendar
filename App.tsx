import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  checkUnsyncedChanges,
  createAccountForGuest,
  refreshEmailVerified,
  resendVerification,
  signInAsGuest,
  signInWithEmail,
  signOutOfAccount,
  signUpWithEmail,
  socialAccountForGuest,
  socialSignIn,
  subscribeToAuth,
  verificationRetryAfterMs,
} from './src/auth/firebaseAuthService';
import { useAuthUser, type AuthUser } from './src/auth/useAuthUser';
import { useMyCalendar } from './src/calendar/useMyCalendar';
import { firestoreCalendarDeps } from './src/data/calendars';
import { findInviteByCode } from './src/data/invites';
import { firebaseReady, firestore } from './src/firebase';
import { MainScreen } from './src/ui/MainScreen';
import { CalendarErrorScreen, CalendarLoadingScreen, InviteScreen } from './src/ui/screens/CalendarGateScreens';
import { CreateAccountScreen } from './src/ui/screens/CreateAccountScreen';
import { GuestSignOutDialog } from './src/ui/screens/GuestSignOutDialog';
import { SignInScreen } from './src/ui/screens/SignInScreen';
import { colors, fontFiles } from './src/ui/theme';
import { useSignOut } from './src/ui/useSignOut';

const signOutDeps = { checkUnsyncedChanges, signOut: signOutOfAccount };
const calendarDeps = firestoreCalendarDeps(firestore, refreshEmailVerified);
const findByCode = (code: string) => findInviteByCode(firestore, code);
const verifyLink = { resend: resendVerification, retryAfterMs: verificationRetryAfterMs };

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
        <SignInScreen
          signIn={signInWithEmail}
          signUp={signUpWithEmail}
          signInAsGuest={signInAsGuest}
          social={socialSignIn}
        />
      ) : (
        // Keyed by uid so nothing from one account's screens survives into the next.
        <SignedIn key={auth.user.uid} user={auth.user} />
      )}
    </SafeAreaProvider>
  );
}

// A guest can open "create an account" from any of these screens, as every one offers signing out.
function SignedIn({ user }: { user: AuthUser }) {
  const [creatingAccount, setCreatingAccount] = useState(false);
  const openCreateAccount = useCallback(() => setCreatingAccount(true), []);
  const closeCreateAccount = useCallback(() => setCreatingAccount(false), []);
  const { signOut, busy, askingGuest, stay, signOutAnyway } = useSignOut(signOutDeps, user.isGuest);
  const covered = creatingAccount || askingGuest;
  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={covered}
      >
        <CalendarGate user={user} signOut={signOut} busy={busy} onCreateAccount={openCreateAccount} />
      </View>
      {askingGuest && (
        <GuestSignOutDialog
          onCreateAccount={() => {
            stay();
            openCreateAccount();
          }}
          onStay={stay}
          onSignOut={signOutAnyway}
        />
      )}
      {creatingAccount && (
        <CreateAccountScreen
          createAccount={createAccountForGuest}
          social={socialAccountForGuest}
          onClose={closeCreateAccount}
        />
      )}
    </View>
  );
}

type CalendarGateProps = { user: AuthUser; signOut: () => void; busy: boolean; onCreateAccount: () => void };

function CalendarGate({ user, signOut, busy, onCreateAccount }: CalendarGateProps) {
  const calendar = useMyCalendar(calendarDeps, user);

  if (calendar.status === 'loading') return <CalendarLoadingScreen onSignOut={signOut} signingOut={busy} />;
  if (calendar.status === 'error') {
    return <CalendarErrorScreen onRetry={calendar.retry} onSignOut={signOut} signingOut={busy} />;
  }
  if (calendar.status === 'removed') {
    // TODO(UI): placeholder so a removed calendar never opens as if nothing happened. Replace with
    // the read-only view (readRemovedCalendar) and the one-time notice (useRemovedCalendars), with a
    // button that calls calendar.moveOn (ADR-0008).
    return <CalendarErrorScreen onRetry={calendar.moveOn} onSignOut={signOut} signingOut={busy} />;
  }
  if (calendar.status === 'invited') {
    return (
      <InviteScreen
        email={user.email}
        emailVerified={user.emailVerified}
        invites={calendar.invites}
        onAccept={calendar.accept}
        onStartOwnCalendar={calendar.startOwnCalendar}
        findInviteByCode={findByCode}
        verifyLink={verifyLink}
        onSignOut={signOut}
        signingOut={busy}
      />
    );
  }

  // Keyed by calendar, so nothing open in one calendar stays open after switching to another.
  return (
    <MainScreen
      key={calendar.calendarId}
      user={user}
      calendarId={calendar.calendarId}
      onSignOut={signOut}
      onCreateAccount={onCreateAccount}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  blank: { flex: 1, backgroundColor: colors.page },
});
