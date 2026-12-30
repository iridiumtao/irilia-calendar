import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { press } from '../theme';

type TapProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  // Corner radius of the dark layer; defaults to the button's own borderRadius.
  shadeRadius?: number;
  // false: no dark layer, for buttons that darken a part of themselves through children(pressed).
  shade?: boolean;
  // How far it shrinks while pressed; wide cards shrink less, so they don't jump.
  scale?: number;
  children?: React.ReactNode | ((pressed: boolean) => React.ReactNode);
};

// Every button in the app: while a finger is down it shrinks a little and darkens, at once and
// with no animation, so a press feels immediate.
export function Tap({ style, shadeRadius, shade = true, scale = press.scale, children, ...props }: TapProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  const radius = shadeRadius ?? (flat.borderRadius as number | undefined) ?? 0;
  // A row that rounds only some corners (the ends of a grouped list) gives the shade the same ones.
  const corners = Object.fromEntries(
    (['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const)
      .filter((key) => flat[key] !== undefined)
      .map((key) => [key, flat[key]]),
  );
  return (
    <Pressable {...props} style={({ pressed }) => [style, pressed && { transform: [{ scale }] }]}>
      {({ pressed }) => (
        <>
          {typeof children === 'function' ? children(pressed) : children}
          {shade && pressed && <View pointerEvents="none" style={[styles.shade, { borderRadius: radius }, corners]} />}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: press.shade },
});
