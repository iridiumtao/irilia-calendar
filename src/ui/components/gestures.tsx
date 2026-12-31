import { useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { TrashIcon } from '../icons';
import { colors, fonts } from '../theme';

// A horizontal drag: far enough sideways, and more sideways than up or down, so the page still
// scrolls and buttons still take taps.
const sideways = (dx: number, dy: number) => Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5;

// Whether a drag that ended at dx, moving at vx, counts as going toward `side` (-1 left, 1 right):
// pushed past `far`, or a quick flick that way. The flick must go the same way as the push, so
// dragging out and flicking back (changing your mind) never counts.
export const moved = (dx: number, vx: number, far: number, side: -1 | 1) =>
  side * dx > far || (side * dx > 20 && side * vx > 0.5);

// Swipe to the next or previous page of something, such as a month or a day. The content follows
// the finger, leaves on the side it was pushed to, and the next page comes in from the other side.
// step is +1 for a swipe to the left (next), -1 for a swipe to the right (previous).
export function useSwipePager(onPage: (step: 1 | -1) => void) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;

  const responder = useMemo(() => {
    const back = () => Animated.spring(x, { toValue: 0, speed: 30, bounciness: 0, useNativeDriver: true }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => sideways(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        const step = moved(g.dx, g.vx, width * 0.2, -1) ? 1 : moved(g.dx, g.vx, width * 0.2, 1) ? -1 : 0;
        if (!step) return back();
        Animated.timing(x, {
          toValue: -step * width,
          duration: 120,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }).start(() => {
          onPageRef.current(step);
          // Off screen on the other side, so the new page slides in from there.
          x.setValue(step * width);
          Animated.timing(x, {
            toValue: 0,
            duration: 200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start();
        });
      },
      onPanResponderTerminate: back,
    });
  }, [width, x]);

  return { panHandlers: responder.panHandlers, style: { transform: [{ translateX: x }] } };
}

type SwipeOffProps = {
  enabled: boolean;
  label: string; // shown on the way out, e.g. "Delete"
  onSwiped: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

// A card you can push off the table: it follows the finger, tilting a little, and if pushed far
// enough it slides away and fades, then onSwiped runs. Otherwise it settles back in place.
// The label shows in the space the card uncovers, fully red once letting go would delete.
export function SwipeOff({ enabled, label, onSwiped, style, children }: SwipeOffProps) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const onSwipedRef = useRef(onSwiped);
  onSwipedRef.current = onSwiped;

  const responder = useMemo(() => {
    const back = () => Animated.spring(x, { toValue: 0, speed: 24, bounciness: 6, useNativeDriver: true }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => enabled && sideways(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        // Far enough to clear the table, or a quick flick.
        const far = Math.min(AWAY, width * 0.25);
        const side = moved(g.dx, g.vx, far, -1) ? -1 : moved(g.dx, g.vx, far, 1) ? 1 : 0;
        if (!side) return back();
        Animated.timing(x, {
          toValue: side * width * 1.1,
          duration: 200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start(() => {
          onSwipedRef.current();
          // Normally the card is gone by now. If it is still here (the delete was refused), it
          // comes back to its place.
          setTimeout(back, 1000);
        });
      },
      onPanResponderTerminate: back,
    });
  }, [enabled, width, x]);

  const rotate = x.interpolate({
    inputRange: [-width, 0, width],
    outputRange: ['-14deg', '0deg', '14deg'],
    extrapolate: 'clamp',
  });
  const opacity = x.interpolate({
    inputRange: [-width, -width * 0.5, 0, width * 0.5, width],
    outputRange: [0, 1, 1, 1, 0],
    extrapolate: 'clamp',
  });
  // A little tag trails the card on the side it moves away from: pushed left, it hangs off the card's
  // right edge. It grows in with the push and pops slightly at the point where letting go deletes.
  const far = Math.min(AWAY, width * 0.25);
  const grow = (sign: 1 | -1) => {
    const at = (d: number) => sign * d;
    const range = sign > 0 ? [0, far * 0.7, far, far * 1.4] : [-far * 1.4, -far, -far * 0.7, 0];
    const values = sign > 0 ? [0.4, 1, 1.15, 1] : [1, 1.15, 1, 0.4];
    return {
      opacity: x.interpolate({
        inputRange: sign > 0 ? [0, at(far * 0.5)] : [at(far * 0.5), 0],
        outputRange: sign > 0 ? [0, 1] : [1, 0],
        extrapolate: 'clamp',
      }),
      transform: [{ scale: x.interpolate({ inputRange: range, outputRange: values, extrapolate: 'clamp' }) }],
    };
  };
  return (
    <Animated.View {...responder.panHandlers} style={[style, { opacity, transform: [{ translateX: x }, { rotate }] }]}>
      {children}
      <View
        style={[styles.tagSpot, styles.tagBefore]}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[styles.tag, grow(1)]}>
          <TrashIcon size={16} color={colors.dangerText} />
          <Text style={styles.tagText}>{label}</Text>
        </Animated.View>
      </View>
      <View
        style={[styles.tagSpot, styles.tagAfter]}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[styles.tag, grow(-1)]}>
          <TrashIcon size={16} color={colors.dangerText} />
          <Text style={styles.tagText}>{label}</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

// How far a card is pushed before letting go deletes it.
const AWAY = 90;

type EdgeSwipeBackProps = {
  onBack: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

// iOS has no system back gesture for these pages (they are layers, not a navigation stack), so a
// drag from the left edge slides the page away to the right and goes back, as iOS pages do.
// Android has its own back gesture, handled with BackHandler, so there this is a plain view.
export function EdgeSwipeBack({ onBack, style, children }: EdgeSwipeBackProps) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const responder = useMemo(() => {
    const back = () => Animated.spring(x, { toValue: 0, speed: 30, bounciness: 0, useNativeDriver: true }).start();
    return PanResponder.create({
      // Where the finger came down is moveX - dx: x0 stays 0 until this view has taken the drag.
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.moveX - g.dx < 30 && g.dx > 10 && g.dx > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_, g) => {
        if (g.dx < width * 0.35 && g.vx < 0.5) return back();
        Animated.timing(x, {
          toValue: width,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start(() => onBackRef.current());
      },
      onPanResponderTerminate: back,
    });
  }, [width, x]);

  if (Platform.OS !== 'ios') return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View {...responder.panHandlers} style={[style, styles.edge, { transform: [{ translateX: x }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Beside the card, vertically centred: before it (pushed right) or after it (pushed left).
  tagSpot: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  tagBefore: { right: '100%', marginRight: 10 },
  tagAfter: { left: '100%', marginLeft: 10 },
  tag: {
    height: 34,
    paddingLeft: 10,
    paddingRight: 13,
    borderRadius: 17,
    backgroundColor: colors.dangerSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tagText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.dangerText },
  // A shadow along the left edge, seen while the page slides away.
  edge: {
    shadowColor: colors.shadowRaised,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: -4, height: 0 },
  },
});
