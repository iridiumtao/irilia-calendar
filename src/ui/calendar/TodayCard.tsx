import { Animated, StyleSheet, Text, View } from 'react-native';

import type { Meal } from '../../model/mealPlan';
import { useSwipePager } from '../components/gestures';
import { Tap } from '../components/Tap';
import { addDays, shortDate, weekdayName } from '../dates';
import { t } from '../i18n';
import { MealTypeIcon } from '../icons';
import { mealTitle, typeLabel, type People, type Person } from '../people';
import { cjkText, colors, fonts, mealTypeLook } from '../theme';

type TodayCardProps = {
  day: string; // the day shown: today unless swiped to another
  today: string;
  people: People;
  mine?: Meal;
  theirs?: Meal;
  onOpen: (person: Person) => void;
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
export function TodayCard({ day, today, people, mine, theirs, onOpen, onStep }: TodayCardProps) {
  const { me, partner, canEdit } = people;
  const pager = useSwipePager(onStep);
  const title = dayTitle(day, today);
  return (
    <View {...pager.panHandlers} style={styles.card}>
      <Animated.View style={pager.style}>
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
            emptyText={canEdit ? t('planYourMeal') : t('noPlanYet')}
            onPress={() => onOpen(me)}
          />
          {partner && (
            <Entry
              person={partner}
              meal={theirs}
              emptyText={canEdit ? t('planTheirMeal', { name: partner.name }) : t('noPlanYet')}
              onPress={() => onOpen(partner)}
            />
          )}
        </View>
      </Animated.View>
    </View>
  );
}

type EntryProps = { person: Person; meal?: Meal; emptyText: string; onPress: () => void };

function Entry({ person, meal, emptyText, onPress }: EntryProps) {
  const title = meal ? mealTitle(meal) : emptyText;
  const note = meal ? typeLabel(meal.type) : person.name;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={`${person.name}: ${title}${meal ? `, ${note}` : ''}`}
      onPress={onPress}
      style={styles.entry}
    >
      <View style={styles.dots}>
        <View style={[styles.dot, { backgroundColor: person.dot }]}>
          <Text style={[styles.initial, { color: person.dotInk }]}>{person.initial}</Text>
        </View>
        {/* A planned meal's type sits beside the initial, the same size; its name is in the type chooser. */}
        {meal && (
          <View style={[styles.dot, styles.typeDot]}>
            <MealTypeIcon type={meal.type} size={15} color={mealTypeLook[meal.type].line} strokeWidth={2.2} />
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
  card: {
    marginTop: 40,
    marginHorizontal: 16,
    paddingTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 6,
    borderRadius: 22,
    backgroundColor: colors.card,
    overflow: 'hidden', // the days slide in and out inside the card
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
    backgroundColor: colors.page,
  },
  text: { flex: 1, minWidth: 0 },
  entryTitle: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 19, color: colors.ink },
  note: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.inkSoft },
});
