import { memo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Trip } from '../../model/mealPlan';
import { Avatars } from '../components/Avatars';
import { SwipeToDelete } from '../components/SwipeToDelete';
import { Tap } from '../components/Tap';
import { t } from '../i18n';
import { BagIcon } from '../icons';
import type { People, Person } from '../people';
import { cjkText, colors, fonts } from '../theme';
import { tripLeft, tripsToShop, tripTitle, tripWhen, type Doc } from './trips';

type ShoppingScreenProps = {
  people: People;
  trips: Doc<Trip>[];
  bottomSpace: number;
  onOpenTrip: (trip: Doc<Trip>) => void;
  onDeleteTrip: (trip: Doc<Trip>) => void;
  onOpenMembers: () => void;
};

// What is still to buy: your trips as cards, your partner's in a quieter list below, as in the design.
export const ShoppingScreen = memo(function ShoppingScreen(props: ShoppingScreenProps) {
  const { people, trips, bottomSpace, onOpenTrip, onDeleteTrip, onOpenMembers } = props;
  const row = (trip: Doc<Trip>, owner: Person, big: boolean) => (
    <SwipeToDelete
      key={trip.id}
      label={t('delete')}
      enabled={people.canEdit}
      onDelete={() => onDeleteTrip(trip)}
      style={big && styles.cardShape}
    >
      <TripRow trip={trip} owner={owner} big={big} onPress={() => onOpenTrip(trip)} />
    </SwipeToDelete>
  );
  const { me, partner } = people;
  const mine = tripsToShop(trips, me.uid);
  const theirs = partner ? tripsToShop(trips, partner.uid) : [];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomSpace + 16 }}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('shoppingTab')}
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
            <View style={styles.group}>{theirs.map((trip) => row(trip, partner, false))}</View>
          </View>
        )}
      </View>
    </ScrollView>
  );
});

function TripRow(props: { trip: Doc<Trip>; owner: Person; big?: boolean; onPress: () => void }) {
  const { trip, owner, big, onPress } = props;
  const title = tripTitle(trip);
  const when = tripWhen(trip);
  const left = tripLeft(trip);
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={`${owner.name}: ${title}, ${when}, ${left}`}
      onPress={onPress}
      style={big ? styles.card : styles.row}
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
        <Text numberOfLines={1} style={[styles.left, !big && styles.leftSmall, cjkText(left)]}>
          {left}
        </Text>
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
  cardShape: { borderRadius: 20 },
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
  group: {
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.divider,
    gap: 1,
  },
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
