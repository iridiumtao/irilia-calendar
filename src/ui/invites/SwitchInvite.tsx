import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { EmailNotVerifiedError } from '../../calendar/myCalendar';
import { OwnCalendarSharedError } from '../../data/switchCalendar';
import { Role, type InviteEntry } from '../../model/mealPlan';
import { Button } from '../components/Button';
import { VerifyNotice, type VerifyLink } from '../components/VerifyNotice';
import { t } from '../i18n';
import { colors, fonts } from '../theme';

// Someone invited a person who already has a calendar (#17 case C, ADR-0006 邀請流程的畫面). A card
// on the calendar says who; switching asks first, because the current calendar is given up and
// nothing is merged.

export function InviteCard({
  invite,
  onLook,
  onLater,
}: {
  invite: InviteEntry;
  onLook: () => void;
  onLater: () => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t('inviteCardTitle', { email: invite.invitedByEmail })}</Text>
      <Text style={styles.cardLine}>{t('inviteCardLine')}</Text>
      <View style={styles.cardButtons}>
        <Button label={t('takeALook')} onPress={onLook} style={styles.cardButton} />
        <Button label={t('notNow')} variant="text" onPress={onLater} style={styles.cardButton} />
      </View>
    </View>
  );
}

// What switching does to the calendar the user is in now. null while their role isn't known yet.
export type SwitchFrom = 'own' | 'shared' | 'member' | null;

type Note = 'verify' | 'shared' | 'failed' | null;

export function SwitchDialog(props: {
  invite: InviteEntry;
  from: SwitchFrom;
  myEmail: string | null;
  verifyLink: VerifyLink;
  onSwitch: () => Promise<void>;
  withdrawn: boolean; // no longer in the live list of invites
  onClose: () => void;
}) {
  const { invite, from, withdrawn, onClose } = props;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const shared = from === 'shared' || note === 'shared';

  // Withdrawn while the user is still deciding: nothing left to switch to. Not while switching, as the
  // switch itself takes the invite out of the list on this phone first, nor after a failure is shown.
  useEffect(() => {
    if (withdrawn && !busy && note === null) onClose();
  }, [withdrawn, busy, note, onClose]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) onClose();
      return true;
    });
    return () => sub.remove();
  }, [busy, onClose]);

  // Once switched, the calendar that opens replaces this screen; until then it stays busy.
  const go = () => {
    setBusy(true);
    setNote(null);
    props.onSwitch().catch((error: unknown) => {
      setBusy(false);
      setNote(
        error instanceof EmailNotVerifiedError
          ? 'verify'
          : error instanceof OwnCalendarSharedError
            ? 'shared'
            : 'failed',
      );
    });
  };

  return (
    <View style={styles.layer}>
      <Pressable
        style={styles.backdrop}
        accessibilityRole="button"
        accessibilityLabel={t('stay')}
        onPress={busy ? undefined : onClose}
      />
      <View style={styles.dialog} accessibilityViewIsModal accessibilityRole="alert">
        <Text accessibilityRole="header" style={styles.title}>
          {t('switchTitle', { email: invite.invitedByEmail })}
        </Text>
        {shared ? (
          <>
            <Text style={styles.line}>{t('switchShared')}</Text>
            <Button label={t('ok')} onPress={onClose} />
          </>
        ) : (
          <>
            <Text style={styles.role}>{t(invite.role === Role.Viewer ? 'roleViewerLine' : 'roleEditorLine')}</Text>
            <Text style={styles.line}>{t(from === 'member' ? 'switchLeaveLine' : 'switchOwnLine')}</Text>
            {note === 'verify' && (
              <VerifyNotice
                title={t('verifyEmailTitle')}
                line={t('switchVerifyLine', { email: props.myEmail ?? '' })}
                link={props.verifyLink}
              />
            )}
            {note === 'failed' && (
              <Text accessibilityRole="alert" style={styles.line}>
                {t('switchFailed')}
              </Text>
            )}
            <Button label={t('switchJoin')} onPress={go} busy={busy} disabled={from === null} />
            <Button label={t('stay')} variant="text" onPress={onClose} disabled={busy} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 18,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    gap: 6,
  },
  cardTitle: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 23, color: colors.ink },
  cardLine: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.inkSoft },
  cardButtons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  cardButton: { flexShrink: 1 },
  layer: { ...StyleSheet.absoluteFill, zIndex: 30, elevation: 30, alignItems: 'center', justifyContent: 'center' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  dialog: {
    width: 326,
    maxWidth: '90%',
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
    borderRadius: 32,
    backgroundColor: colors.card,
    gap: 8,
  },
  title: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 26, color: colors.ink, textAlign: 'center' },
  role: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 22, color: colors.ink, textAlign: 'center' },
  line: {
    marginBottom: 8,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
    textAlign: 'center',
  },
});
