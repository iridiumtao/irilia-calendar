import { StyleSheet, Text, View } from 'react-native';

import type { Meal } from '../../model/mealPlan';
import { Tap } from '../components/Tap';
import { shortDate } from '../dates';
import { t } from '../i18n';
import { MealTypeIcon } from '../icons';
import { mealTitle, typeLabel, type People, type Person } from '../people';
import { cjkText, colors, fonts, mealTypeLook } from '../theme';

type TodayCardProps = {
  today: string;
  people: People;
  mine?: Meal;
  theirs?: Meal;
  onOpen: (person: Person) => void;
};

export function TodayCard({ today, people, mine, theirs, onOpen }: TodayCardProps) {
  const { me, partner, canEdit } = people;
  return (
    <View style={styles.card} accessibilityLabel={t('today')}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('today')}
        </Text>
        <Text style={styles.date}>{shortDate(today)}</Text>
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
