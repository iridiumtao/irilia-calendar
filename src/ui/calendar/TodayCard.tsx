import { Animated, StyleSheet, Text, View } from 'react-native';

import type { Look } from '../../model/appearanceDefaults';
import type { HexColor, Meal, Trip } from '../../model/mealPlan';
import { useSwipePager } from '../components/gestures';
import { Tap } from '../components/Tap';
import { addDays, shortDate, weekdayName } from '../dates';
import { t } from '../i18n';
import { BagIcon, MealIconShape } from '../icons';
import { defaultTypeLabel, mealLabel, useMealTitle, type People, type Person } from '../people';
import { cjkText, colors, fonts } from '../theme';
import { tripLeft, tripTitle } from '../todos/trips';

type Doc<T> = T & { id: string };

type TodayCardProps = {
  day: string; // the day shown: today unless swiped to another
  today: string;
  people: People;
  look: Look;
  background: HexColor;
  mine?: Meal;
  theirs?: Meal;
  trips: Doc<Trip>[]; // the day's lists, yours first
  onOpen: (person: Person) => void;
  onOpenTrip: (trip: Doc<Trip>) => void;
  onStep: (step: 1 | -1) => void; // swipe left for the next day, right for the day before
};

// "Today", "Tomorrow", "Yesterday", else the weekday.
const dayTitle = (day: string, today: string) =>
  day === today
    ? t('today')
    : day === addDays(today, 1)
      ? t('tomorrow')
      : day === addDays(today, -1)
        ? t('yesterday')
        : weekdayName(day);

// The Today card. Swiped sideways it shows other days; the calendar marks that day with a glow.
export function TodayCard(props: TodayCardProps) {
  const { day, today, people, look, background, mine, theirs, trips, onOpen, onOpenTrip, onStep } = props;
  const { me, partner, canEdit } = people;
  const pager = useSwipePager(onStep);
  const title = dayTitle(day, today);
  return (
    // The whole card slides out, and the next day's card slides in, with its lists below it.
    <Animated.View {...pager.panHandlers} style={[styles.stack, pager.style]}>
      <View style={styles.card}>
        {/* Screen readers move between days by swiping up or down on the heading. */}
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${title}, ${shortDate(day)}`}
          accessibilityHint={t('dayCardHint')}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          style={styles.heading}
        >
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.date}>{shortDate(day)}</Text>
        </View>
        <View style={styles.columns}>
          <Entry
            person={me}
            meal={mine}
            look={look}
            background={background}
            emptyText={canEdit ? t('planYourMeal') : t('noPlanYet')}
            onPress={() => onOpen(me)}
          />
          {partner && (
            <Entry
              person={partner}
              meal={theirs}
              look={look}
              background={background}
              emptyText={canEdit ? t('planTheirMeal', { name: partner.name }) : t('noPlanYet')}
              onPress={() => onOpen(partner)}
            />
          )}
        </View>
      </View>
      {trips.length > 0 && (
        <View style={[styles.card, styles.lists]} accessibilityLabel={t('shoppingThisDay')}>
          {trips.map((trip) => {
            const owner = trip.ownerUid === me.uid ? me : partner;
            const name = tripTitle(trip);
            const left = tripLeft(trip);
            return (
              <Tap
                key={trip.id}
                accessibilityRole="button"
                accessibilityLabel={[`${owner?.name ?? ''}: ${name}`, left].filter(Boolean).join(', ')}
                onPress={() => onOpenTrip(trip)}
                style={styles.listRow}
              >
                <View style={[styles.dot, styles.bag, { backgroundColor: owner?.dot ?? colors.partner }]}>
                  <BagIcon size={14} color={owner?.dotInk ?? colors.ink} strokeWidth={2.2} />
                </View>
                <Text numberOfLines={1} style={[styles.entryTitle, styles.listName, cjkText(name)]}>
                  {name}
                </Text>
                {left ? (
                  <Text numberOfLines={1} style={[styles.note, styles.listLeft, cjkText(left)]}>
                    {left}
                  </Text>
                ) : null}
              </Tap>
            );
          })}
        </View>
      )}
    </Animated.View>
  );
}

type EntryProps = {
  person: Person;
  meal?: Meal;
  look: Look;
  background: HexColor;
  emptyText: string;
  onPress: () => void;
};

function Entry({ person, meal, look, background, emptyText, onPress }: EntryProps) {
  const mealTitle = useMealTitle();
  const title = meal ? mealTitle(meal) : emptyText;
  const type = meal ? look.types[meal.type] : undefined;
  const note = meal ? type?.name || defaultTypeLabel(meal.type) : person.name;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={`${person.name}: ${meal ? mealLabel(title, note) : title}`}
      onPress={onPress}
      style={styles.entry}
    >
      <View style={styles.dots}>
        <View style={[styles.dot, { backgroundColor: person.dot }]}>
          <Text style={[styles.initial, { color: person.dotInk }]}>{person.initial}</Text>
        </View>
        {/* A planned meal's type sits beside the initial, the same size; its name is in the type chooser. */}
        {type && (
          <View style={[styles.dot, styles.typeDot, { backgroundColor: background }]}>
            <MealIconShape icon={type.icon} size={15} color={type.color} strokeWidth={2.2} />
          </View>
        )}
      </View>
      <View style={styles.text}>
        <Text style={[styles.entryTitle, cjkText(title)]} numberOfLines={1}>
          {title}
        </Text>
        {!meal && (
          <Text style={styles.note} numberOfLines={1}>
            {note}
          </Text>
        )}
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  // The day card and, below it, a card for the day's lists.
  stack: { marginTop: 40, gap: 10 },
  card: {
    marginHorizontal: 16,
    paddingTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 6,
    borderRadius: 22,
    backgroundColor: colors.card,
  },
  heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 24, color: colors.ink },
  date: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.inkSoft },
  columns: { flexDirection: 'row', gap: 12 },
  entry: { borderRadius: 12, flex: 1, minWidth: 0, height: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.bodyBold, fontSize: 12 },
  dots: { flexDirection: 'row', alignItems: 'center' },
  typeDot: {
    marginLeft: -5,
    borderWidth: 2,
    borderColor: colors.card,
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  text: { flex: 1, minWidth: 0 },
  entryTitle: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 19, color: colors.ink },
  lists: { paddingTop: 4, paddingBottom: 4 },
  listRow: { minHeight: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bag: { width: 26, height: 26, borderRadius: 13 },
  listName: { flexShrink: 1 },
  listLeft: { flex: 1, textAlign: 'right' },
  note: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.inkSoft },
});
