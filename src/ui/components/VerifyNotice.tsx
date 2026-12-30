import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ResendResult } from '../../auth/verificationEmail';
import { t } from '../i18n';
import { colors, fonts } from '../theme';
import { Button } from './Button';

// resendVerification and verificationRetryAfterMs from src/auth/firebaseAuthService.ts.
export type VerifyLink = { resend: () => Promise<ResendResult>; retryAfterMs: () => number };

const seconds = (ms: number) => Math.ceil(ms / 1000);

// "Verify your email first", with a resend button that waits a minute between sends and counts down,
// so it never looks tappable and then says "too soon" (src/auth/verificationEmail.ts).
export function VerifyNotice(props: {
  title: string;
  line: string;
  link: VerifyLink;
  onVerified?: () => void; // the link was opened already; nothing was sent
  children?: React.ReactNode; // another way on, below the resend button
}) {
  const { link, onVerified } = props;
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed' | 'verified'>('idle');
  const [sentTo, setSentTo] = useState('');
  const [wait, setWait] = useState(() => seconds(link.retryAfterMs()));

  const counting = wait > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setWait(seconds(link.retryAfterMs())), 1000);
    return () => clearInterval(timer);
  }, [counting, link]);

  const send = () => {
    setStatus('sending');
    link.resend().then(
      (result) => {
        if (result.status === 'sent') {
          setStatus('sent');
          setSentTo(result.email);
          setWait(seconds(result.retryAfterMs));
        } else if (result.status === 'tooSoon') {
          setStatus('idle');
          setWait(seconds(result.retryAfterMs));
        } else if (result.status === 'alreadyVerified') {
          setStatus('verified');
          onVerified?.();
        } else {
          setStatus('failed');
        }
      },
      () => setStatus('failed'),
    );
  };

  if (status === 'verified') {
    return (
      <View accessibilityRole="alert" style={styles.notice}>
        <Text style={styles.title}>{t('emailVerifiedNow')}</Text>
      </View>
    );
  }

  return (
    <View accessibilityRole="alert" style={styles.notice}>
      <Text style={styles.title}>{props.title}</Text>
      <Text style={styles.line}>{props.line}</Text>
      {status === 'sent' && <Text style={styles.line}>{t('verificationSentTo', { email: sentTo })}</Text>}
      <Button
        label={counting ? t('resendIn', { seconds: String(wait) }) : t('resendVerification')}
        variant="outline"
        onPress={send}
        busy={status === 'sending'}
        disabled={counting}
      />
      {status === 'failed' && <Text style={styles.line}>{t('verificationNotSent')}</Text>}
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { alignSelf: 'stretch', padding: 18, borderRadius: 28, backgroundColor: colors.selected, gap: 8 },
  title: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 23, color: colors.ink },
  line: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
