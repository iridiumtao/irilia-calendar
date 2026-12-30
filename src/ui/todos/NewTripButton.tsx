import { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { Tap } from '../components/Tap';
import { t } from '../i18n';
import { PlusIcon } from '../icons';
import { softOf, type People, type Person } from '../people';
import { colors, fonts } from '../theme';

type NewTripButtonProps = {
  people: People;
  bottom: number; // distance from the screen's bottom edge
  onStart: (owner: Person) => void;
};

// The To-Dos tab's floating +. With a partner it first asks whose list it is, since either of you may
// start one for the other; alone it starts yours at once. Your own is the big, easy choice; the
// other person's is a smaller one below it.
export function NewTripButton({ people, bottom, onStart }: NewTripButtonProps) {
  const { me, partner } = people;
  const [choosing, setChoosing] = useState(false);
  // The menu springs up out of the +, and the + turns into an ×.
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(open, { toValue: choosing ? 1 : 0, speed: 22, bounciness: 9, useNativeDriver: true }).start();
  }, [choosing, open]);
  const menuMotion = {
    opacity: open.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
  };
  const turn = open.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });

  useEffect(() => {
    if (!choosing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setChoosing(false);
      return true;
    });
    return () => sub.remove();
  }, [choosing]);

  const start = (owner: Person) => {
    setChoosing(false);
    onStart(owner);
  };

  return (
    <>
      {choosing && (
        <Pressable
          style={styles.backdrop}
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          onPress={() => setChoosing(false)}
        />
      )}
      {choosing && partner && (
        <Animated.View style={[styles.menu, { bottom: bottom + 70 }, menuMotion]} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.menuTitle}>
            {t('whoseTrip')}
          </Text>
          {/* Each person's own colour, as chosen in Settings. */}
          <Tap accessibilityRole="button" onPress={() => start(me)} style={[styles.mine, { backgroundColor: me.dot }]}>
            <View style={[styles.dot, styles.dotOnDark]}>
              {/* In your colour on white, or dark ink when your colour is too light to read on white. */}
              <Text style={[styles.initial, { color: me.dotInk === colors.onDark ? me.dot : colors.ink }]}>
                {me.initial}
              </Text>
            </View>
            <Text style={[styles.mineText, { color: me.dotInk }]}>{t('yourTrip')}</Text>
          </Tap>
          <Tap
            accessibilityRole="button"
            onPress={() => start(partner)}
            style={[styles.theirs, { backgroundColor: softOf(partner.dot) }]}
          >
            <View style={[styles.dot, styles.dotSmall, { backgroundColor: partner.dot }]}>
              <Text style={[styles.initial, styles.initialSmall, { color: partner.dotInk }]}>{partner.initial}</Text>
            </View>
            <Text style={styles.theirsText}>{t('theirTrip', { name: partner.name })}</Text>
          </Tap>
        </Animated.View>
      )}
      <Tap
        accessibilityRole="button"
        accessibilityLabel={t('newShoppingTrip')}
        accessibilityState={{ expanded: choosing }}
        onPress={() => (partner ? setChoosing((v) => !v) : start(me))}
        style={[styles.fab, { bottom, backgroundColor: colors.primary }]}
      >
        <Animated.View style={{ transform: [{ rotate: turn }] }}>
          <PlusIcon size={26} color={colors.onDark} />
        </Animated.View>
      </Tap>
    </>
  );
}

const shadow = {
  shadowColor: colors.shadowRaised,
  shadowOpacity: 0.25,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 6 },
  elevation: 8,
} as const;

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrimLight },
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  menu: {
    position: 'absolute',
    right: 20,
    width: 236,
    padding: 10,
    paddingTop: 12,
    gap: 8,
    borderRadius: 28,
    backgroundColor: colors.card,
    transformOrigin: 'bottom right', // springs out of the + below it
    ...shadow,
  },
  menuTitle: {
    paddingHorizontal: 8,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.inkSoft,
  },
  // Your own list: big and filled, the easy one to hit.
  mine: {
    height: 60,
    paddingHorizontal: 12,
    borderRadius: 30,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mineText: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.onDark },
  // The other person's: smaller and softer, below.
  theirs: {
    height: 44,
    paddingHorizontal: 10,
    borderRadius: 22,
    backgroundColor: colors.partnerSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  theirsText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.inkSoft },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dotOnDark: { backgroundColor: colors.card },
  dotSmall: { width: 26, height: 26, borderRadius: 13 },
  initial: { fontFamily: fonts.bodyBold, fontSize: 16 },
  initialSmall: { fontSize: 12 },
});
