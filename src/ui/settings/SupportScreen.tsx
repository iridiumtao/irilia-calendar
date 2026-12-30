import { useEffect } from 'react';
import { BackHandler, Linking, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SUPPORT_URL } from '../appLinks';
import { Button } from '../components/Button';
import { EdgeSwipeBack } from '../components/gestures';
import { Tap } from '../components/Tap';
import { t } from '../i18n';
import { ChevronIcon } from '../icons';
import { colors, fonts } from '../theme';

// Where to get help: the support page on the web, opened in the browser.
export function SupportScreen({ background, onBack }: { background: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
  const open = () => Linking.openURL(SUPPORT_URL).catch(() => {}); // no browser: the address is shown below
  return (
    <EdgeSwipeBack style={[styles.page, { backgroundColor: background }]} onBack={onBack}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 32,
          paddingLeft: insets.left + 16,
          paddingRight: insets.right + 16,
        }}
      >
        <Tap accessibilityRole="button" onPress={onBack} style={styles.back}>
          <ChevronIcon direction="left" size={22} color={colors.ink} />
          <Text style={styles.backText}>{t('settingsTitle')}</Text>
        </Tap>
        <Text accessibilityRole="header" style={styles.title}>
          {t('support')}
        </Text>
        <Text style={styles.lead}>{t('supportLead')}</Text>
        <Button label={t('openSupportPage')} onPress={open} style={styles.button} />
        <Text selectable style={styles.address}>
          {SUPPORT_URL}
        </Text>
      </ScrollView>
    </EdgeSwipeBack>
  );
}

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, zIndex: 22, elevation: 22 }, // over Settings
  back: {
    alignSelf: 'flex-start',
    height: 44,
    paddingRight: 12,
    marginLeft: -6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 22,
  },
  backText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  title: {
    marginTop: 8,
    marginHorizontal: 8,
    fontFamily: fonts.displayBold,
    fontSize: 30,
    lineHeight: 38,
    color: colors.ink,
  },
  lead: {
    marginTop: 8,
    marginHorizontal: 8,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
  },
  button: { marginTop: 20, marginHorizontal: 8 },
  address: {
    marginTop: 12,
    marginHorizontal: 8,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSoft,
    textAlign: 'center',
  },
});
