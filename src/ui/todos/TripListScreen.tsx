import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import type { Trip } from '../../model/mealPlan';
import { Paws } from '../components/Paws';
import { Tap } from '../components/Tap';
import { shortDate } from '../dates';
import { t } from '../i18n';
import { CalendarIcon, TrashIcon } from '../icons';
import { BackButton, ListPage, NameInput, Title } from '../list/parts';
import type { Person } from '../people';
import { colors, fonts } from '../theme';
import { DatePicker } from './DatePicker';
import { tripTitle } from './trips';

type TripListScreenProps = {
  toast?: React.ReactNode; // Undo after removing an item
  trip: Trip;
  owner: Person;
  mine: boolean;
  canEdit: boolean;
  backLabel: string; // the day it was opened from, or "Shopping"
  onBack: () => void;
  onRename: (name: string) => void;
  onDate: (date: string | null) => void;
  onAdd: (text: string) => void;
  onToggle: (itemId: string, done: boolean) => void;
  onRemove: (itemId: string) => void;
  onDelete: () => void;
};

// A shopping trip's list: the same page as a meal's, with a bag for a title and a date instead of a type.
export function TripListScreen(props: TripListScreenProps) {
  const { trip, owner, mine, canEdit, backLabel, onBack, onDate } = props;
  const insets = useSafeAreaInsets();
  const [choosingDate, setChoosingDate] = useState(false);
  const dateText = trip.date ? shortDate(trip.date) : t('addDate');

  const closeDate = useCallback(() => setChoosingDate(false), []);
  const hardwareBack = useCallback(() => (choosingDate ? setChoosingDate(false) : onBack()), [choosingDate, onBack]);

  const header = (
    <>
      <View style={styles.topRow}>
        <BackButton label={backLabel} onPress={onBack} />
        {canEdit && (
          <Tap
            accessibilityRole="button"
            accessibilityLabel={t('deleteTrip')}
            onPress={props.onDelete}
            style={styles.delete}
          >
            <TrashIcon size={18} color={colors.dangerText} />
            <Text style={styles.deleteText}>{t('delete')}</Text>
          </Tap>
        )}
      </View>
      <View style={[styles.bagWrap, { marginRight: mine ? 24 : 44 }]}>
        {/* The bag's handle, in the owner's colour. */}
        <Svg
          width={96}
          height={40}
          viewBox="0 0 96 40"
          fill="none"
          stroke={owner.dot}
          strokeWidth={5}
          strokeLinecap="round"
          style={styles.handle}
          accessible={false}
        >
          <Path d="M8 40V29A25 25 0 0 1 33 4h30a25 25 0 0 1 25 25v11" />
        </Svg>
        <View style={styles.bag}>
          <View style={[styles.bagLine, { backgroundColor: owner.dot }]} />
          {canEdit ? (
            <NameInput
              name={trip.name}
              label={t('tripName')}
              placeholder={t('tripNamePlaceholder')}
              onRename={props.onRename}
            />
          ) : (
            <Title text={tripTitle(trip)} />
          )}
          <Tap
            shade={false}
            disabled={!canEdit}
            accessibilityRole="button"
            accessibilityLabel={trip.date ? t('tripDate', { date: dateText }) : t('addDate')}
            onPress={() => setChoosingDate(true)}
            style={styles.dateButton}
          >
            {(pressed) => (
              <View
                style={[
                  [styles.datePill, { backgroundColor: colors.page }],
                  pressed && { backgroundColor: colors.selected },
                ]}
              >
                <CalendarIcon size={16} color={colors.ink} strokeWidth={2} />
                <Text style={styles.dateText}>{dateText}</Text>
              </View>
            )}
          </Tap>
        </View>
      </View>
      {!mine && <Paws top={insets.top + 44 + 52} width={58} color={owner.dot} />}
    </>
  );

  return (
    <ListPage
      background={colors.card}
      label={`${owner.name}, ${tripTitle(trip)}`}
      header={header}
      items={trip.items}
      canEdit={canEdit}
      emptyText={t('emptyTrip')}
      addText={t('addToBuy')}
      onAdd={props.onAdd}
      onToggle={props.onToggle}
      onRemove={props.onRemove}
      toast={props.toast}
      onBack={props.onBack}
      onHardwareBack={hardwareBack}
    >
      {choosingDate && (
        <DatePicker
          value={trip.date}
          onClose={closeDate}
          onPick={(date) => {
            setChoosingDate(false);
            if (date !== trip.date) onDate(date);
          }}
        />
      )}
    </ListPage>
  );
}

const styles = StyleSheet.create({
  topRow: { height: 44, paddingRight: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  delete: {
    height: 44,
    paddingHorizontal: 10,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  deleteText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.dangerText },
  bagWrap: { marginLeft: 24, paddingTop: 28 },
  handle: { position: 'absolute', top: 0, left: '50%', marginLeft: -48 },
  bag: {
    minHeight: 122,
    paddingTop: 16,
    paddingHorizontal: 30,
    paddingBottom: 8,
    borderWidth: 1,
    borderColor: colors.line,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    shadowColor: colors.shadowCard,
    shadowOpacity: 0.18,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  bagLine: { position: 'absolute', top: 10, left: 0, right: 0, height: 2 },
  dateButton: { height: 44, justifyContent: 'center' },
  datePill: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: colors.page,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dateText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink },
});
