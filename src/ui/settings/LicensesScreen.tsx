import { useEffect } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EdgeSwipeBack } from '../components/gestures';
import { Tap } from '../components/Tap';
import { t } from '../i18n';
import { ChevronIcon } from '../icons';
import { colors, fonts } from '../theme';
import { FONT_CREDITS, OFL_TEXT } from './licenses';

// The fonts' credits and their license, which the license asks apps to include.
export function LicensesScreen({ background, onBack }: { background: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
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
          {t('licenses')}
        </Text>
        <Text style={styles.lead}>{t('licensesLead')}</Text>
        {FONT_CREDITS.map((font) => (
          <View key={font.name} style={styles.card}>
            <Text accessibilityRole="header" style={styles.name}>
              {font.name}
            </Text>
            <Text style={styles.small}>{font.copyright}</Text>
            <Text style={styles.small}>SIL Open Font License 1.1</Text>
          </View>
        ))}
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.name}>
            SIL Open Font License 1.1
          </Text>
          <Text style={styles.small}>{OFL_TEXT}</Text>
        </View>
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
  card: { marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: colors.card, gap: 6 },
  name: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.inkSoft },
});
