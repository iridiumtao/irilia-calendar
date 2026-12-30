import { useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors } from '../theme';

// A horizontal drag: far enough sideways, and more sideways than up or down, so the page still
// scrolls and buttons still take taps.
const sideways = (dx: number, dy: number) => Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5;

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
        const step = g.dx < -width * 0.2 || g.vx < -0.5 ? 1 : g.dx > width * 0.2 || g.vx > 0.5 ? -1 : 0;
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
  onSwiped: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

// A card you can push off the table: it follows the finger, tilting a little, and if pushed far
// enough it slides away and fades, then onSwiped runs. Otherwise it settles back in place.
export function SwipeOff({ enabled, onSwiped, style, children }: SwipeOffProps) {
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
        const away = Math.abs(g.dx) > Math.min(90, width * 0.25) || Math.abs(g.vx) > 0.5;
        if (!away) return back();
        const side = Math.sign(g.dx || g.vx);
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
  return (
    <Animated.View {...responder.panHandlers} style={[style, { opacity, transform: [{ translateX: x }, { rotate }] }]}>
      {children}
    </Animated.View>
  );
}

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
      onMoveShouldSetPanResponderCapture: (_, g) => g.x0 < 30 && g.dx > 10 && g.dx > Math.abs(g.dy) * 1.5,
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
  // A shadow along the left edge, seen while the page slides away.
  edge: {
    shadowColor: colors.shadowRaised,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: -4, height: 0 },
  },
});
