import { memo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Trip } from '../../model/mealPlan';
import { Avatars } from '../components/Avatars';
import { SwipeOff } from '../components/gestures';
import { Tap } from '../components/Tap';
import { t } from '../i18n';
import { BagIcon } from '../icons';
import type { People, Person } from '../people';
import { cjkText, colors, fonts } from '../theme';
import { tripLeft, tripsToShop, tripTitle, tripWhen, type Doc } from './trips';

type TodosScreenProps = {
  people: People;
  trips: Doc<Trip>[];
  bottomSpace: number;
  onOpenTrip: (trip: Doc<Trip>) => void;
  onDeleteTrip: (trip: Doc<Trip>) => void;
  onOpenMembers: () => void;
};

// What is still to buy: your trips as cards, your partner's in a quieter list below, as in the design.
export const TodosScreen = memo(function TodosScreen(props: TodosScreenProps) {
  const { people, trips, bottomSpace, onOpenTrip, onDeleteTrip, onOpenMembers } = props;
  // Push a list off sideways to delete it, as with a plan in the day pop-up.
  const row = (trip: Doc<Trip>, owner: Person, big: boolean, corners?: object) => (
    <SwipeOff key={trip.id} enabled={people.canEdit} label={t('delete')} onSwiped={() => onDeleteTrip(trip)}>
      <TripRow
        trip={trip}
        owner={owner}
        big={big}
        canEdit={people.canEdit}
        corners={corners}
        onPress={() => onOpenTrip(trip)}
        onDelete={() => onDeleteTrip(trip)}
      />
    </SwipeOff>
  );
  const { me, partner } = people;
  const mine = tripsToShop(trips, me.uid);
  const theirs = partner ? tripsToShop(trips, partner.uid) : [];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomSpace + 16 }}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('todosTab')}
        </Text>
        <Avatars people={people} onPress={onOpenMembers} />
      </View>
      <View style={styles.body}>
        <View>
          <Text accessibilityRole="header" style={styles.heading}>
            {t('yourTrips')}
          </Text>
          {mine.length === 0 && <Text style={styles.empty}>{t('noTripsYet')}</Text>}
          <View style={styles.cards}>{mine.map((trip) => row(trip, me, true))}</View>
        </View>
        {partner && theirs.length > 0 && (
          <View>
            <Text accessibilityRole="header" style={styles.theirHeading}>
              {t('theirTrips', { name: partner.name })}
            </Text>
            <View style={styles.group}>
              {theirs.map((trip, i) =>
                row(trip, partner, false, {
                  ...(i === 0 && styles.groupTop),
                  ...(i === theirs.length - 1 && styles.groupBottom),
                }),
              )}
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
});

type TripRowProps = {
  trip: Doc<Trip>;
  owner: Person;
  big?: boolean;
  canEdit: boolean;
  corners?: object; // rounded ends of the first and last row in your partner's group
  onPress: () => void;
  onDelete: () => void;
};

function TripRow(props: TripRowProps) {
  const { trip, owner, big, canEdit, onPress, onDelete } = props;
  const title = tripTitle(trip);
  const when = tripWhen(trip);
  const left = tripLeft(trip);
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={[`${owner.name}: ${title}`, when, left].filter(Boolean).join(', ')}
      accessibilityActions={canEdit ? [{ name: 'delete', label: t('deleteTrip') }] : undefined}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete()}
      onPress={onPress}
      // A row in your partner's group darkens without shrinking, so the box behind it never shows.
      scale={big ? undefined : 1}
      style={[big ? styles.card : styles.row, props.corners]}
    >
      <View style={[big ? styles.bag : styles.bagSmall, { backgroundColor: owner.dot }]}>
        <BagIcon size={big ? 24 : 18} color={owner.dotInk} strokeWidth={2} />
      </View>
      <View style={styles.text}>
        <View style={styles.line}>
          <Text numberOfLines={1} style={[styles.name, !big && styles.nameSmall, cjkText(title)]}>
            {title}
          </Text>
          <Text style={[styles.when, !big && styles.whenSmall]}>{when}</Text>
        </View>
        {left ? (
          <Text numberOfLines={1} style={[styles.left, !big && styles.leftSmall, cjkText(left)]}>
            {left}
          </Text>
        ) : null}
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 52,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontFamily: fonts.displayBold, fontSize: 32, lineHeight: 36, color: colors.ink },
  body: { paddingTop: 22, paddingHorizontal: 20, gap: 30 },
  heading: { marginBottom: 12, fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: colors.ink },
  theirHeading: {
    marginBottom: 12,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSoft,
  },
  empty: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.inkSoft },
  cards: { gap: 12 },
  card: {
    minHeight: 80,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 20,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: colors.shadowCard,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  // Your partner's lists, one box with a line between rows. Each row rounds its own ends instead of
  // the box clipping them, so a row pushed off to delete isn't cut off.
  group: {
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 20,
    backgroundColor: colors.divider,
    gap: 1,
  },
  groupTop: { borderTopLeftRadius: 19, borderTopRightRadius: 19 },
  groupBottom: { borderBottomLeftRadius: 19, borderBottomRightRadius: 19 },
  row: {
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bag: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bagSmall: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  name: { flex: 1, minWidth: 0, fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 22, color: colors.ink },
  nameSmall: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20 },
  when: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 19, color: colors.inkSoft },
  whenSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  left: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.inkSoft },
  leftSmall: { fontSize: 13, lineHeight: 18 },
});
