import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { Tap } from '../components/Tap';
import { longDate, monthCells, monthName, monthOf, todayKey, weekdayNames, yearOfMonth } from '../dates';
import { t } from '../i18n';
import { ChevronIcon } from '../icons';
import { colors, fonts } from '../theme';

type DatePickerProps = {
  value: string | null;
  onPick: (date: string | null) => void; // null: no date yet
  onClose: () => void;
};

// The design's "Choose a date" card over the trip page: a month of days, and "No date yet".
export function DatePicker({ value, onPick, onClose }: DatePickerProps) {
  const today = todayKey();
  const [month, setMonth] = useState(monthOf(value ?? today));
  const yearNote = yearOfMonth(month) === yearOfMonth(monthOf(today)) ? '' : String(yearOfMonth(month));

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={styles.layer}>
      <Pressable style={styles.backdrop} accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal accessibilityLabel={t('chooseDate')}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.month}>
            {monthName(month)}
            {yearNote ? <Text style={styles.year}>{`  ${yearNote}`}</Text> : null}
          </Text>
          <View style={styles.arrows}>
            <Tap
              accessibilityRole="button"
              accessibilityLabel={t('prevMonth')}
              onPress={() => setMonth(month - 1)}
              style={styles.arrow}
            >
              <ChevronIcon direction="left" size={22} color={colors.ink} />
            </Tap>
            <Tap
              accessibilityRole="button"
              accessibilityLabel={t('nextMonth')}
              onPress={() => setMonth(month + 1)}
              style={styles.arrow}
            >
              <ChevronIcon direction="right" size={22} color={colors.ink} />
            </Tap>
          </View>
        </View>
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {weekdayNames().map((name) => (
            <Text key={name} style={styles.weekday}>
              {name}
            </Text>
          ))}
        </View>
        <View style={styles.grid}>
          {monthCells(month).map((cell) => {
            const on = cell.key === value;
            return (
              <Tap
                key={cell.key}
                shade={false}
                accessibilityRole="button"
                accessibilityLabel={longDate(cell.key)}
                accessibilityState={{ selected: on }}
                onPress={() => onPick(cell.key)}
                style={styles.cell}
              >
                {(pressed) => (
                  <View
                    style={[
                      styles.day,
                      on && styles.dayOn,
                      cell.key === today && styles.today,
                      pressed && !on && styles.dayPressed,
                    ]}
                  >
                    <Text style={[styles.num, !cell.inMonth && styles.numOut, on && styles.numOn]}>{cell.day}</Text>
                  </View>
                )}
              </Tap>
            );
          })}
        </View>
        <Tap accessibilityRole="button" onPress={() => onPick(null)} style={styles.noDate}>
          <Text style={styles.noDateText}>{t('noDateYet')}</Text>
        </Tap>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 30, elevation: 30, alignItems: 'center', justifyContent: 'center' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10, 28, 22, 0.5)' },
  card: {
    width: 346,
    paddingTop: 16,
    paddingHorizontal: 19,
    paddingBottom: 10,
    borderRadius: 32,
    backgroundColor: colors.card,
    shadowColor: '#0A1C16',
    shadowOpacity: 0.3,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  header: {
    marginLeft: 8,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  month: { fontFamily: fonts.displayBold, fontSize: 24, lineHeight: 30, color: colors.ink },
  year: { fontFamily: fonts.displayBold, fontSize: 15, color: colors.inkSoft },
  arrows: { flexDirection: 'row' },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row' },
  weekday: {
    width: 44,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    lineHeight: 22,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  grid: { width: 308, flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.inkSoft },
  dayPressed: { backgroundColor: colors.selected },
  today: { borderWidth: 2, borderColor: colors.ink },
  num: { paddingTop: 4, fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  numOut: { color: colors.inkMuted },
  numOn: { color: colors.onDark },
  noDate: { height: 48, marginTop: 4, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  noDateText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.inkSoft },
});
