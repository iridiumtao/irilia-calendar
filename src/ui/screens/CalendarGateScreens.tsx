import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoiceInProgressError, EmailNotVerifiedError } from '../../calendar/myCalendar';
import { Role, type InviteEntry } from '../../model/mealPlan';
import { Button } from '../components/Button';
import { t } from '../i18n';
import { colors, fonts } from '../theme';

// Shown while the user's calendar is being found or created. A new phone that is offline can stay
// here for good, so sign-out is always offered, and after a while we say why it is waiting.
const SLOW_AFTER_MS = 6000;

type SignOutProps = { onSignOut: () => void; signingOut: boolean };

export function CalendarLoadingScreen({ onSignOut, signingOut }: SignOutProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Frame onSignOut={onSignOut} signingOut={signingOut}>
      <ActivityIndicator size="large" color={colors.inkSoft} accessibilityLabel={t('appLoading')} />
      {slow && (
        <Text accessibilityRole="alert" style={styles.line}>
          {t('calendarLoadingSlow')}
        </Text>
      )}
    </Frame>
  );
}

export function CalendarErrorScreen({ onRetry, onSignOut, signingOut }: SignOutProps & { onRetry: () => void }) {
  return (
    <Frame onSignOut={onSignOut} signingOut={signingOut}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('calendarErrorTitle')}
      </Text>
      <Text style={styles.line}>{t('calendarErrorLine')}</Text>
      <Button label={t('tryAgain')} onPress={onRetry} style={styles.retry} />
    </Frame>
  );
}

type InviteScreenProps = SignOutProps & {
  email: string | null; // the signed-in email, where the verification link goes
  invites: InviteEntry[];
  onAccept: (invite: InviteEntry) => Promise<void>;
  onStartOwnCalendar: () => void;
  onResendVerification: () => Promise<void>;
};

type Note = 'verify' | 'joinFailed' | null;

// First sign-in with invites waiting (ADR-0004): show who each is from and let the user choose.
// Never accepts for them. Accepting needs a verified email and a connection; both failures say what
// to do. After a successful accept the screen stays, busy, until the calendar opens.
export function InviteScreen(props: InviteScreenProps) {
  const { invites, onSignOut, signingOut } = props;
  const [joining, setJoining] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [resend, setResend] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  const accept = (invite: InviteEntry) => {
    setJoining(invite.id);
    setNote(null);
    props.onAccept(invite).catch((error: unknown) => {
      // Another choice is already on its way; that one decides what opens.
      if (error instanceof ChoiceInProgressError) return;
      setJoining(null);
      setNote(error instanceof EmailNotVerifiedError ? 'verify' : 'joinFailed');
    });
  };

  const sendLink = () => {
    setResend('sending');
    props.onResendVerification().then(
      () => setResend('sent'),
      () => setResend('failed'),
    );
  };

  const choosing = joining !== null;

  return (
    <Frame onSignOut={onSignOut} signingOut={signingOut} scroll>
      <Text accessibilityRole="header" style={styles.title}>
        {t('invitedTitle')}
      </Text>
      <Text style={styles.line}>{t('invitedLine')}</Text>

      {invites.map((invite) => (
        <View key={invite.id} style={styles.invite}>
          <Text style={styles.inviteFrom}>{t('invitedBy', { email: invite.invitedByEmail })}</Text>
          <Text style={styles.inviteRole}>
            {t(invite.role === Role.Viewer ? 'roleViewerLine' : 'roleEditorLine')}
          </Text>
          <Button
            // Spoken with who it is from, since there can be more than one.
            label={invites.length > 1 ? t('acceptInviteFrom', { email: invite.invitedByEmail }) : t('acceptInvite')}
            onPress={() => accept(invite)}
            busy={joining === invite.id}
            disabled={choosing && joining !== invite.id}
          />
        </View>
      ))}

      {note === 'verify' && (
        <View accessibilityRole="alert" style={styles.notice}>
          <Text style={styles.noticeTitle}>{t('verifyEmailTitle')}</Text>
          <Text style={styles.noticeLine}>{t('verifyEmailLine', { email: props.email ?? '' })}</Text>
          {resend === 'sent' ? (
            <Text style={styles.noticeLine}>{t('verificationSent')}</Text>
          ) : (
            <Button
              label={t('resendVerification')}
              variant="outline"
              onPress={sendLink}
              busy={resend === 'sending'}
            />
          )}
          {resend === 'failed' && <Text style={styles.noticeLine}>{t('verificationNotSent')}</Text>}
        </View>
      )}
      {note === 'joinFailed' && (
        <Text accessibilityRole="alert" style={styles.line}>
          {t('joinFailed')}
        </Text>
      )}

      <Button label={t('startOwnCalendar')} variant="text" onPress={props.onStartOwnCalendar} disabled={choosing} />
    </Frame>
  );
}

function Frame({
  onSignOut,
  signingOut,
  scroll = false,
  children,
}: SignOutProps & { scroll?: boolean; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
      {scroll ? (
        // Several invites or the verify notice can be taller than a small phone.
        <ScrollView contentContainerStyle={styles.scrollCenter}>{children}</ScrollView>
      ) : (
        <View style={styles.center}>{children}</View>
      )}
      <Button label={t('signOut')} variant="text" onPress={onSignOut} busy={signingOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page, paddingHorizontal: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  title: { fontFamily: fonts.displayBold, fontSize: 28, lineHeight: 32, color: colors.ink, textAlign: 'center' },
  line: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: colors.inkSoft, textAlign: 'center' },
  retry: { alignSelf: 'stretch', marginTop: 8 },
  scrollCenter: { flexGrow: 1, justifyContent: 'center', gap: 16, paddingVertical: 24 },
  invite: {
    alignSelf: 'stretch',
    padding: 18,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    gap: 10,
  },
  inviteFrom: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 24, color: colors.ink },
  inviteRole: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.inkSoft },
  notice: { alignSelf: 'stretch', padding: 18, borderRadius: 28, backgroundColor: colors.selected, gap: 8 },
  noticeTitle: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 23, color: colors.ink },
  noticeLine: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
