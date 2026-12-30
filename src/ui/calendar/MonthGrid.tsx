import { memo, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { listColorHex } from '../../data/lookValues';
import type { Look } from '../../model/appearanceDefaults';
import { MealColor, type HexColor, type Meal, type Trip } from '../../model/mealPlan';
import { useSwipePager } from '../components/gestures';
import { longDate, monthCells, weekdayNames, type Cell, type MonthIndex } from '../dates';
import { t } from '../i18n';
import { BagIcon, MealIconShape } from '../icons';
import { allDone, defaultTypeLabel, mealLabel, softOf, useMealTitle, type People } from '../people';
import { colors, fonts, press } from '../theme';

type Doc<T> = T & { id: string };

export type DayData = { mine?: Doc<Meal>; theirs?: Doc<Meal>; myTrips: Doc<Trip>[]; theirTrips: Doc<Trip>[] };

type MonthGridProps = {
  month: MonthIndex;
  today: string;
  selected: string; // the day card's day
  people: People;
  look: Look;
  background: HexColor;
  dayData: (key: string) => DayData;
  onPickDay: (key: string) => void;
  onStepMonth: (step: 1 | -1) => void; // swiping the days: left for next month, right for previous
};

export function MonthGrid(props: MonthGridProps) {
  const { month, today, selected, people, look, background, dayData, onPickDay, onStepMonth } = props;
  const pager = useSwipePager(onStepMonth);
  // The grid's own width: on a rotated phone the sides of the window sit under the camera cutout
  // and navigation bar, so the window's width would push Sunday off the screen.
  const window = useWindowDimensions();
  const [width, setWidth] = useState<number | null>(null);
  const cells = monthCells(month);
  const cellWidth = ((width ?? window.width) - 4) / 7;
  const rowHeight = cells.length > 35 ? 62 : 74;

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.row} accessible={false} importantForAccessibility="no-hide-descendants">
        {weekdayNames().map((name) => (
          <Text key={name} style={[styles.weekday, { width: cellWidth }]}>
            {name}
          </Text>
        ))}
      </View>
      <Animated.View {...pager.panHandlers} style={[styles.grid, pager.style]}>
        {cells.map((cell) => (
          <DayCell
            key={cell.key}
            cell={cell}
            isToday={cell.key === today}
            glows={cell.key === selected}
            data={dayData(cell.key)}
            people={people}
            look={look}
            background={background}
            width={cellWidth}
            height={rowHeight}
            onPress={onPickDay}
          />
        ))}
      </Animated.View>
    </View>
  );
}

type DayCellProps = {
  cell: Cell;
  isToday: boolean;
  glows: boolean;
  data: DayData;
  people: People;
  look: Look;
  background: HexColor;
  width: number;
  height: number;
  onPress: (key: string) => void;
};

// Also drawn in Settings' preview, with made-up days.
export const DayCell = memo(function DayCell(props: DayCellProps) {
  const { cell, isToday, glows, data, people, look, background, width, height, onPress } = props;
  const { mine, theirs, myTrips, theirTrips } = data;
  const iShop = myTrips.length > 0;
  const theyShop = theirTrips.length > 0;
  // The other person's type is left out when it matches yours (ADR-0004).
  const showTheirs = !!theirs && !(mine && mine.type === theirs.type);
  const fill = mine ? listColorHex(look, mine.backgroundColor) : colors.card;
  // Page colour, not 'transparent': on Android a circle that starts transparent and later gets a
  // colour (a day from next month's row, once you move to that month) loses its rounded corners.
  const mealTitle = useMealTitle();
  const cellFill = cell.inMonth || (mine && mine.backgroundColor !== MealColor.Color1) ? fill : background;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cellLabel(cell.key, data, people, look, mealTitle)}
      onPress={() => onPress(cell.key)}
      style={[styles.cell, { width, height }]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.circle,
            { backgroundColor: cellFill },
            isToday && styles.today,
            glows && styles.glow,
            pressed && styles.pressed,
          ]}
        >
          {/* Mounted only while pressed, so no circle's colour ever changes from transparent. */}
          {pressed && <View style={styles.pressShade} />}
          {/* The day numbers fill a fixed circle, so they keep their size when the phone's text is larger. */}
          <Text allowFontScaling={false} style={[styles.number, !cell.inMonth && styles.numberOut]}>
            {cell.day}
          </Text>
          <View style={styles.mineIcon}>
            {mine && <MealIconShape icon={look.types[mine.type].icon} size={23} color={look.types[mine.type].color} />}
          </View>
          {showTheirs && theirs && (
            <View
              style={[
                styles.theirBadge,
                { borderColor: background, backgroundColor: people.partner ? softOf(people.partner.dot) : colors.partnerSoft },
              ]}
            >
              <MealIconShape icon={look.types[theirs.type].icon} size={13} color={colors.inkSoft} strokeWidth={2} />
            </View>
          )}
          {theyShop && (
            <View
              style={[
                [styles.bag, { borderColor: background }],
                styles.theirBag,
                // Each person's own colour, as chosen in Settings.
                { backgroundColor: people.partner?.dot ?? colors.partnerSoft },
                iShop ? styles.theirBagShifted : null,
              ]}
            >
              {!iShop && <BagIcon size={11} color={people.partner?.dotInk ?? colors.inkSoft} />}
            </View>
          )}
          {iShop && (
            <View style={[[styles.bag, { borderColor: background }], styles.myBag, { backgroundColor: people.me.dot }]}>
              <BagIcon size={11} color={people.me.dotInk} />
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
});

function cellLabel(
  key: string,
  { mine, theirs, myTrips, theirTrips }: DayData,
  { me, partner }: People,
  look: Look,
  mealTitle: (meal: Meal) => string,
) {
  const meal = (who: string, m: Meal) =>
    t('cellMeal', { name: who, meal: mealLabel(mealTitle(m), look.types[m.type].name || defaultTypeLabel(m.type)) }) +
    (allDone(m.items) ? `, ${t('cellDone')}` : '');
  const parts = [longDate(key)];
  if (mine) parts.push(meal(me.name, mine));
  if (theirs && partner) parts.push(meal(partner.name, theirs));
  for (const trip of [...myTrips, ...theirTrips])
    parts.push(t('cellShopping', { name: trip.name.trim() || t('newTripName') }));
  return parts.join(', ');
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 2, paddingTop: 40 },
  row: { flexDirection: 'row' },
  weekday: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    lineHeight: 22,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: 53,
    height: 53,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  today: { borderWidth: 2, borderColor: colors.ink },
  glow: { boxShadow: `0 0 12px 4px ${colors.glow}` },
  // Press feedback: the circle shrinks a little and darkens, whatever its colour.
  pressed: { transform: [{ scale: press.scale }] },
  pressShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 27,
    backgroundColor: press.shade,
  },
  number: {
    height: 18,
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
    includeFontPadding: false,
  },
  numberOut: { color: colors.inkMuted },
  mineIcon: { height: 23, marginBottom: -1, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  theirBadge: {
    position: 'absolute',
    bottom: -3,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    backgroundColor: colors.partnerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bag: {
    position: 'absolute',
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  theirBag: { top: 1.7, right: -2.9, backgroundColor: colors.partnerSoft },
  myBag: { top: 1.7, right: -2.9, backgroundColor: colors.me },
  // When you both shop that day, yours keeps the usual place and your partner's peeks out behind it.
  theirBagShifted: { top: -4, right: 3.2 },
});
