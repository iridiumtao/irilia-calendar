import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { t } from '../i18n';
import { colors, fonts } from '../theme';
import { Tap } from './Tap';

// "Plan deleted · Undo", for the few seconds before a delete is saved.
export function UndoToast({ text, onUndo, style }: { text: string; onUndo: () => void; style?: StyleProp<ViewStyle> }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <View style={[styles.toast, style]} accessibilityLiveRegion="polite">
      <Text style={styles.text} numberOfLines={1}>
        {text}
      </Text>
      <Tap accessibilityRole="button" onPress={onUndo} style={styles.undo}>
        <Text style={styles.undoText}>{t('undo')}</Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 30,
    elevation: 30,
    minHeight: 52,
    paddingLeft: 20,
    paddingRight: 6,
    borderRadius: 26,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    boxShadow: '0 4px 14px rgba(10, 28, 22, 0.25)',
  },
  text: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.onDark },
  undo: { height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  undoText: { fontFamily: fonts.bodyBold, fontSize: 16, color: '#BFE3DA' },
});
