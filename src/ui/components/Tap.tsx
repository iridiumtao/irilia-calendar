import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { press } from '../theme';

type TapProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  // Corner radius of the dark layer; defaults to the button's own borderRadius.
  shadeRadius?: number;
  // false: no dark layer, for buttons that darken a part of themselves through children(pressed).
  shade?: boolean;
  children?: React.ReactNode | ((pressed: boolean) => React.ReactNode);
};

// Every button in the app: while a finger is down it shrinks a little and darkens, at once and
// with no animation, so a press feels immediate.
export function Tap({ style, shadeRadius, shade = true, children, ...props }: TapProps) {
  const radius = shadeRadius ?? (StyleSheet.flatten(style)?.borderRadius as number | undefined) ?? 0;
  return (
    <Pressable {...props} style={({ pressed }) => [style, pressed && styles.pressed]}>
      {({ pressed }) => (
        <>
          {typeof children === 'function' ? children(pressed) : children}
          {shade && pressed && <View pointerEvents="none" style={[styles.shade, { borderRadius: radius }]} />}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { transform: [{ scale: press.scale }] },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: press.shade },
});
