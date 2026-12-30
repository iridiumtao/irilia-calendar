import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatInviteCode, normalizeInviteCode } from '../../model/inviteCode';
import type { InviteEntry } from '../../model/mealPlan';
import { t } from '../i18n';
import { colors, fonts } from '../theme';
import { Button } from './Button';

// Finds the invite a code belongs to (ADR-0010). It only looks it up: whoever shows this then says
// who the invite is from and lets the user decide.
export function InviteCodeForm(props: {
  findInvite: (code: string) => Promise<InviteEntry | null>; // findInviteByCode in src/data/invites.ts
  onFound: (invite: InviteEntry) => void;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<'codeNotFound' | 'codeNotChecked' | null>(null);

  // An answer that comes after the user has left must not open anything.
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const go = async () => {
    if (busy) return;
    const code = normalizeInviteCode(text);
    if (!code) return setNote('codeNotFound');
    setBusy(true);
    setNote(null);
    try {
      const invite = await props.findInvite(code);
      if (!shown.current) return;
      if (invite) {
        Keyboard.dismiss();
        props.onFound(invite);
      } else {
        setNote('codeNotFound');
      }
    } catch {
      setNote('codeNotChecked');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      <Text style={styles.label}>{t('inviteCode')}</Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={t('inviteCode')}
          value={text}
          onChangeText={(next) => {
            setText(next);
            setNote(null);
          }}
          onSubmitEditing={go}
          placeholder={formatInviteCode('K7mQ29xRTb')}
          placeholderTextColor={colors.inkMuted}
          autoCapitalize="none" // capital and small letters differ
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="go"
          style={styles.input}
        />
        <Button label={t('continue')} variant="outline" onPress={go} busy={busy} style={styles.button} />
      </View>
      {note && (
        <Text accessibilityRole="alert" style={styles.note}>
          {t(note)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { alignSelf: 'stretch', gap: 6 },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 52,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderColor: colors.outline,
    borderRadius: 26,
    backgroundColor: colors.card,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  button: { minHeight: 52 },
  note: { marginTop: 4, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
