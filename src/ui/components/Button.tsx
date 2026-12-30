import { ActivityIndicator, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts } from '../theme';
import { Tap } from './Tap';

type Variant = 'primary' | 'outline' | 'text' | 'danger'; // danger: red text, for ending something

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

// The design's pill buttons: filled, outlined, or a plain text link.
export function Button({ label, onPress, variant = 'primary', busy = false, disabled = false, style }: ButtonProps) {
  const off = disabled || busy;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[
        styles.base,
        styles[variant],
        variant === 'primary' && { backgroundColor: colors.primary },
        off && styles.dimmed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={variant === 'primary' ? colors.onDark : colors.ink} />
      ) : (
        <Text
          style={[
            styles.label,
            variant === 'primary'
              ? styles.labelOnDark
              : variant === 'text'
                ? styles.labelLink
                : variant === 'danger'
                  ? styles.labelDanger
                  : null,
          ]}
        >
          {label}
        </Text>
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primary: { backgroundColor: colors.primary },
  outline: { borderWidth: 1.5, borderColor: colors.outline },
  text: { minHeight: 44 },
  danger: { minHeight: 44 },
  dimmed: { opacity: 0.6 },
  label: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink, textAlign: 'center' },
  labelOnDark: { color: colors.onDark },
  labelLink: { color: colors.inkSoft },
  labelDanger: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.dangerText },
});
