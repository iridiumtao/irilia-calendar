import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { Tap } from '../components/Tap';
import { t } from '../i18n';
import { PlusIcon } from '../icons';
import type { People, Person } from '../people';
import { colors, fonts } from '../theme';

type NewTripButtonProps = {
  people: People;
  bottom: number; // distance from the screen's bottom edge
  onStart: (owner: Person) => void;
};

// The shopping tab's floating +. With a partner it first asks whose trip it is, since either of
// you may start one for the other; alone it starts yours at once.
export function NewTripButton({ people, bottom, onStart }: NewTripButtonProps) {
  const { me, partner } = people;
  const [choosing, setChoosing] = useState(false);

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
        <View style={[styles.menu, { bottom: bottom + 68 }]} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.menuTitle}>
            {t('whoseTrip')}
          </Text>
          {[me, partner].map((person) => (
            <Tap key={person.uid} accessibilityRole="button" onPress={() => start(person)} style={styles.option}>
              <View style={[styles.dot, { backgroundColor: person.dot }]}>
                <Text style={[styles.initial, { color: person.dotInk }]}>{person.initial}</Text>
              </View>
              <Text style={styles.optionText}>
                {person === me ? t('yourTrip') : t('theirTrip', { name: person.name })}
              </Text>
            </Tap>
          ))}
        </View>
      )}
      <Tap
        accessibilityRole="button"
        accessibilityLabel={t('newShoppingTrip')}
        accessibilityState={{ expanded: choosing }}
        onPress={() => (partner ? setChoosing((v) => !v) : start(me))}
        style={[styles.fab, { bottom }]}
      >
        <PlusIcon size={26} color={colors.onDark} />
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
    minWidth: 200,
    paddingTop: 12,
    paddingBottom: 6,
    paddingHorizontal: 6,
    borderRadius: 22,
    backgroundColor: colors.card,
    ...shadow,
  },
  menuTitle: {
    marginBottom: 4,
    paddingHorizontal: 12,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  option: { height: 48, paddingHorizontal: 10, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.bodyBold, fontSize: 13 },
  optionText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
});
