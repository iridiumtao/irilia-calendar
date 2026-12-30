import { memo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Tap } from '../components/Tap';

import type { Meal, Trip } from '../../model/mealPlan';
import { monthName, monthOf, yearOfMonth } from '../dates';
import { t } from '../i18n';
import { Avatars } from '../components/Avatars';
import { ChevronIcon } from '../icons';
import type { People, Person } from '../people';
import { colors, fonts } from '../theme';
import { MonthGrid } from './MonthGrid';
import { TodayCard } from './TodayCard';
import { useDayData } from './useDayData';

type Doc<T> = T & { id: string };

type CalendarScreenProps = {
  today: string;
  people: People;
  meals: Doc<Meal>[];
  trips: Doc<Trip>[];
  bottomSpace: number;
  onPickDay: (key: string) => void;
  onOpenMeal: (key: string, person: Person) => void;
  onOpenMembers: () => void;
  header: React.ReactNode;
};

// Memoised so opening the day pop-up does not redraw the whole month underneath it.
export const CalendarScreen = memo(function CalendarScreen(props: CalendarScreenProps) {
  const { today, people, meals, trips, bottomSpace, onPickDay, onOpenMeal, onOpenMembers, header } = props;
  const [month, setMonth] = useState(() => monthOf(today));

  const dayData = useDayData(meals, trips, people);

  const todays = dayData(today);
  const yearNote = yearOfMonth(month) === yearOfMonth(monthOf(today)) ? '' : String(yearOfMonth(month));

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomSpace + 16 }}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" style={styles.title}>
            {monthName(month)}
            {yearNote ? <Text style={styles.year}>{`  ${yearNote}`}</Text> : null}
          </Text>
          {header}
        </View>
        <View style={styles.monthButtons}>
          <RoundButton label={t('prevMonth')} onPress={() => setMonth(month - 1)}>
            <ChevronIcon direction="left" size={22} color={colors.ink} />
          </RoundButton>
          <RoundButton label={t('nextMonth')} onPress={() => setMonth(month + 1)}>
            <ChevronIcon direction="right" size={22} color={colors.ink} />
          </RoundButton>
        </View>
        <Avatars people={people} onPress={onOpenMembers} />
      </View>
      <MonthGrid month={month} today={today} people={people} dayData={dayData} onPickDay={onPickDay} />
      <TodayCard
        today={today}
        people={people}
        mine={todays.mine}
        theirs={todays.theirs}
        onOpen={(person) => onOpenMeal(today, person)}
      />
    </ScrollView>
  );
});

function RoundButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.round}>
      {children}
    </Tap>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleBlock: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  year: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.inkSoft },
  monthButtons: { flexDirection: 'row', marginRight: 6 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
