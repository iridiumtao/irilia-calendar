import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '../theme';
import { Button } from './Button';

// The design's question card over a dimmed screen. The filled button is the safe choice: keeping things
// as they are, or mainLabel when there is something better to do, with keeping as a plain link below it.
export function ConfirmDialog(props: {
  title: string;
  line: string;
  mainLabel?: string;
  onMain?: () => void;
  keepLabel: string;
  goLabel: string;
  onKeep: () => void;
  onGo: () => void;
}) {
  return (
    <View style={styles.layer}>
      <Pressable
        style={styles.backdrop}
        accessibilityRole="button"
        accessibilityLabel={props.keepLabel}
        onPress={props.onKeep}
      />
      <View style={styles.dialog} accessibilityViewIsModal accessibilityRole="alert">
        <Text accessibilityRole="header" style={styles.dialogTitle}>
          {props.title}
        </Text>
        <Text style={styles.dialogLine}>{props.line}</Text>
        {props.mainLabel && props.onMain && <Button label={props.mainLabel} onPress={props.onMain} />}
        <Button label={props.keepLabel} variant={props.mainLabel ? 'text' : 'primary'} onPress={props.onKeep} />
        <Button label={props.goLabel} variant="danger" onPress={props.onGo} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 5, alignItems: 'center', justifyContent: 'center' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  dialog: {
    width: 326,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
    borderRadius: 32,
    backgroundColor: colors.card,
    gap: 4,
  },
  dialogTitle: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 26, color: colors.ink, textAlign: 'center' },
  dialogLine: {
    marginTop: 4,
    marginBottom: 16,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
    textAlign: 'center',
  },
});
