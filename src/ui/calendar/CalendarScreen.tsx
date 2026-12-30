import { memo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Tap } from '../components/Tap';

import type { Meal, Trip } from '../../model/mealPlan';
import { monthName, monthOf, yearOfMonth } from '../dates';
import { t } from '../i18n';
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
  onSignOut: () => void;
  header: React.ReactNode;
};

// Memoised so opening the day pop-up does not redraw the whole month underneath it.
export const CalendarScreen = memo(function CalendarScreen(props: CalendarScreenProps) {
  const { today, people, meals, trips, bottomSpace, onPickDay, onOpenMeal, onSignOut, header } = props;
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
        <Avatars people={people} onSignOut={onSignOut} />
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

// Sharing settings come with Phase 2. The design has no sign-out yet, so until Settings exists
// the avatars open a menu with it.
function Avatars({ people: { me, partner }, onSignOut }: { people: People; onSignOut: () => void }) {
  const list = partner ? [me, partner] : [me];
  const label = t('sharingWith', { names: list.map((p) => p.name).join(', ') });
  const openMenu = () =>
    Alert.alert(label, undefined, [
      { text: t('signOut'), style: 'destructive', onPress: onSignOut },
      { text: t('cancel'), style: 'cancel' },
    ]);
  return (
    <Tap style={styles.avatars} accessibilityRole="button" accessibilityLabel={label} onPress={openMenu}>
      {list.map((p, i) => (
        <View key={p.uid} style={[styles.avatar, { backgroundColor: p.dot }, i > 0 && styles.avatarStacked]}>
          <Text style={[styles.avatarText, { color: p.dotInk }]}>{p.initial}</Text>
        </View>
      ))}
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
  avatars: {
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 44,
    height: 44,
    justifyContent: 'flex-end',
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarStacked: {
    marginLeft: -5,
    borderWidth: 2,
    borderColor: colors.page,
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  avatarText: { fontFamily: fonts.bodyBold, fontSize: 13 },
});
