import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts } from '../theme';
import { Tap } from './Tap';

const BUTTON = 88; // width of the Delete button a swipe uncovers
const OPEN_AT = 44; // a shorter swipe springs back

type SwipeToDeleteProps = {
  label: string; // the button's word, e.g. "Delete"
  onDelete: () => void;
  enabled: boolean;
  style?: StyleProp<ViewStyle>; // the row's outer shape, e.g. its corner radius
  children: React.ReactNode;
};

// A row that slides left to uncover a Delete button, like Mail or Messages; a long swipe deletes
// at once. Screen readers get a "Delete" action on the row instead of the swipe.
export function SwipeToDelete({ label, onDelete, enabled, style, children }: SwipeToDeleteProps) {
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(0);
  const offset = useRef(0); // 0 closed, -BUTTON open
  const [open, setOpen] = useState(false);

  const settle = (to: number) => {
    offset.current = to;
    setOpen(to !== 0);
    Animated.spring(x, { toValue: to, useNativeDriver: true, speed: 28, bounciness: 0 }).start();
  };

  const remove = () => {
    Animated.timing(x, { toValue: -width.current, duration: 140, useNativeDriver: true }).start(onDelete);
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        // Only a mostly sideways drag; up and down stay with the list's scrolling.
        onMoveShouldSetPanResponderCapture: (_, g) =>
          enabled && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => x.setValue(Math.min(0, offset.current + g.dx)),
        onPanResponderRelease: (_, g) => {
          const at = offset.current + g.dx;
          if (width.current && at < -width.current * 0.6) remove();
          else settle(at < -OPEN_AT || (offset.current < 0 && g.dx < 0) ? -BUTTON : 0);
        },
        onPanResponderTerminate: () => settle(offset.current),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled],
  );

  return (
    <View
      style={[styles.wrap, style]}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
      accessibilityActions={enabled ? [{ name: 'delete', label }] : undefined}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete()}
    >
      {enabled && (
        // Shown only while the row slides: a press shrinks the row a little, which would otherwise
        // uncover the red around its edges.
        <Animated.View
          style={[
            styles.behind,
            { opacity: x.interpolate({ inputRange: [-2, 0], outputRange: [1, 0], extrapolate: 'clamp' }) },
          ]}
        >
          <Tap
            accessibilityRole="button"
            accessibilityElementsHidden={!open}
            importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
            onPress={remove}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{label}</Text>
          </Tap>
        </Animated.View>
      )}
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
        {/* While open, a tap on the row closes it instead of opening the trip. */}
        {open && <Tap shade={false} style={StyleSheet.absoluteFill} onPress={() => settle(0)} accessible={false} />}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  behind: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.danger,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  button: { width: BUTTON, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onDark },
});
