import { memo, useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Tap } from '../components/Tap';

import type { Look } from '../../model/appearanceDefaults';
import type { HexColor, Meal, Trip } from '../../model/mealPlan';
import { addDays, monthName, monthOf, yearOfMonth } from '../dates';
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
  look: Look;
  background: HexColor;
  meals: Doc<Meal>[];
  trips: Doc<Trip>[];
  bottomSpace: number;
  onPickDay: (key: string) => void;
  onOpenMeal: (key: string, person: Person) => void;
  onOpenMembers: () => void;
  onOpenTrip: (trip: Doc<Trip>) => void;
  header: React.ReactNode;
  banner?: React.ReactNode; // above the month, e.g. an invite; keep its identity stable (memo)
};

// Memoised so opening the day pop-up does not redraw the whole month underneath it.
export const CalendarScreen = memo(function CalendarScreen(props: CalendarScreenProps) {
  const { today, people, look, background, meals, trips, bottomSpace, header, banner } = props;
  const { onPickDay, onOpenMeal, onOpenMembers, onOpenTrip } = props;
  const [month, setMonth] = useState(() => monthOf(today));
  // The day the day card shows; it glows on the calendar, today included.
  const [selected, setSelected] = useState(today);
  const pickDay = useCallback(
    (key: string) => {
      setSelected(key);
      onPickDay(key);
    },
    [onPickDay],
  );
  const stepDay = (step: number) => {
    const next = addDays(selected, step);
    setSelected(next);
    setMonth(monthOf(next));
  };
  const goToday = () => {
    setSelected(today);
    setMonth(monthOf(today));
  };
  const away = month !== monthOf(today) || selected !== today;

  const dayData = useDayData(meals, trips, people);

  const shown = dayData(selected);
  const yearNote = yearOfMonth(month) === yearOfMonth(monthOf(today)) ? '' : String(yearOfMonth(month));

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomSpace + 16 }}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
            {monthName(month)}
            {yearNote ? <Text style={styles.year}>{`  ${yearNote}`}</Text> : null}
          </Text>
          {header}
        </View>
        <View style={styles.monthButtons}>
          {/* Only when away from today, so the header stays quiet the rest of the time. */}
          {away && (
            <Tap
              accessibilityRole="button"
              accessibilityLabel={t('jumpToTodayLabel')}
              onPress={goToday}
              style={styles.todayButton}
            >
              <Text style={styles.todayText}>{t('jumpToToday')}</Text>
            </Tap>
          )}
          <RoundButton label={t('prevMonth')} onPress={() => setMonth(month - 1)}>
            <ChevronIcon direction="left" size={22} color={colors.ink} />
          </RoundButton>
          <RoundButton label={t('nextMonth')} onPress={() => setMonth(month + 1)}>
            <ChevronIcon direction="right" size={22} color={colors.ink} />
          </RoundButton>
        </View>
        <Avatars people={people} onPress={onOpenMembers} />
      </View>
      {banner}
      <MonthGrid
        month={month}
        today={today}
        selected={selected}
        people={people}
        look={look}
        background={background}
        dayData={dayData}
        onPickDay={pickDay}
        onStepMonth={(step) => setMonth(month + step)}
      />
      <TodayCard
        day={selected}
        today={today}
        people={people}
        look={look}
        background={background}
        mine={shown.mine}
        theirs={shown.theirs}
        trips={[...shown.myTrips, ...shown.theirTrips]}
        onOpen={(person) => onOpenMeal(selected, person)}
        onOpenTrip={onOpenTrip}
        onStep={stepDay}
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
  monthButtons: { flexDirection: 'row', alignItems: 'center', marginRight: 6 },
  todayButton: {
    height: 34,
    marginRight: 2,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
