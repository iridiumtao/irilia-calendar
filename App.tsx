import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  checkUnsyncedChanges,
  refreshEmailVerified,
  signInWithEmail,
  signOutOfAccount,
  signUpWithEmail,
  subscribeToAuth,
} from './src/auth/firebaseAuthService';
import { useAuthUser, type AuthUser } from './src/auth/useAuthUser';
import { useMyCalendar } from './src/calendar/useMyCalendar';
import { firestoreCalendarDeps } from './src/data/calendars';
import { firebaseReady, firestore } from './src/firebase';
import { Button } from './src/ui/components/Button';
import { t } from './src/ui/i18n';
import { CalendarErrorScreen, CalendarLoadingScreen } from './src/ui/screens/CalendarGateScreens';
import { SignInScreen } from './src/ui/screens/SignInScreen';
import { colors, fontFiles, fonts } from './src/ui/theme';
import { useSignOut } from './src/ui/useSignOut';
// TEMPORARY (src/sharing): placeholder invite screens, to be replaced by the UI teammate.
import { InvitedScreen } from './src/sharing/InvitedScreen';
import { NewInviteNotice } from './src/sharing/NewInviteNotice';
import { ShareCalendarScreen } from './src/sharing/ShareCalendarScreen';
import {
  acceptInviteNow,
  cancelInviteNow,
  inviteNow,
  useCalendarInvites,
  useMyPendingInvites,
} from './src/sharing/connected';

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
  if (calendar.status === 'invited') {
    // TEMPORARY (src/sharing): replace with the real "you've been invited" screen.
    return (
      <InvitedScreen
        invites={calendar.invites}
        accept={calendar.accept}
        startOwnCalendar={calendar.startOwnCalendar}
        onSignOut={signOut}
        signingOut={busy}
      />
    );
  }

  return <ReadyPlaceholder user={user} calendarId={calendar.calendarId} signOut={signOut} busy={busy} />;
}

type ReadyProps = { user: AuthUser; calendarId: string; signOut: () => void; busy: boolean };

function ReadyPlaceholder({ user, calendarId, signOut, busy }: ReadyProps) {
  // TEMPORARY (src/sharing): the invite prompt and the share screen are placeholders; the real UI
  // decides where they live once the calendar screen exists.
  const [sharing, setSharing] = useState(false);
  const myInvites = useMyPendingInvites(user.email);

  if (sharing) return <SharePlaceholder user={user} calendarId={calendarId} onClose={() => setSharing(false)} />;

  // Placeholder until the calendar screen lands (next step).
  return (
    <View style={[styles.blank, styles.center]}>
      <Text accessibilityRole="header" style={styles.title}>
        {user.displayName ?? user.email}
      </Text>
      <Text style={styles.line}>{calendarId}</Text>
      {/* TEMPORARY (src/sharing) */}
      <NewInviteNotice invites={myInvites} accept={(invite) => acceptInviteNow(user, invite)} />
      <Button label="共用行事曆" variant="text" onPress={() => setSharing(true)} />
      <Button label={t('signOut')} variant="text" onPress={signOut} busy={busy} />
    </View>
  );
}

// TEMPORARY (src/sharing): keeps the invites listener running only while the share screen is open.
function SharePlaceholder({ user, calendarId, onClose }: { user: AuthUser; calendarId: string; onClose: () => void }) {
  const invites = useCalendarInvites(calendarId);
  return (
    <ShareCalendarScreen
      invites={invites}
      invite={(email, role) => inviteNow(user, calendarId, email, role)}
      cancel={(email) => cancelInviteNow(calendarId, email)}
      onClose={onClose}
    />
  );
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: colors.page },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  title: { fontFamily: fonts.displayBold, fontSize: 28, color: colors.ink, textAlign: 'center' },
  line: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft },
});
