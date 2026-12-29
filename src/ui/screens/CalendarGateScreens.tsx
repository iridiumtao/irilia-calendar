import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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

function Frame({ onSignOut, signingOut, children }: SignOutProps & { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.center}>{children}</View>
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
});
