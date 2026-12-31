import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { MealType, type MealColor, type Meal, type Trip } from '../../model/mealPlan';
import { SwipeOff } from '../components/gestures';
import { Paws } from '../components/Paws';
import { ColorPicker } from '../list/MealListScreen';
import { Tap } from '../components/Tap';
import { longDate, shortDate } from '../dates';
import { t } from '../i18n';
import { BagIcon, CloseIcon, MealTypeIcon } from '../icons';
import { fillOf, mealLabel, typeLabel, useMealTitle, type People, type Person } from '../people';
import { cjkText, colors, fonts, mealTypeLook, press } from '../theme';
import type { DayData } from './MonthGrid';

type Doc<T> = T & { id: string };

// Space between the pop-up and the screen edge, and from the screen edge to your partner's card.
const INSET = 10;
const THEIR_RIGHT = INSET + 24;

const TYPES = [MealType.Cook, MealType.EatOut, MealType.Leftovers, MealType.NotSure];

type DayPopupProps = {
  day: string;
  people: People;
  data: DayData;
  onClose: () => void;
  onPlan: (owner: Person, type: MealType) => void;
  onOpenMeal: (meal: Doc<Meal>) => void;
  onDeleteMeal: (meal: Doc<Meal>) => void;
  onColor: (meal: Doc<Meal>, color: MealColor) => void; // the day's colour, from the date
  onOpenTrip: (trip: Doc<Trip>) => void;
};

export function DayPopup(props: DayPopupProps) {
  const { day, people, data, onClose, onPlan, onOpenMeal, onDeleteMeal, onOpenTrip } = props;
  // Tapping the date shows the day's colours; the day takes its colour from your plan, so this needs one.
  const [picking, setPicking] = useState(false);
  const canColor = !!data.mine && people.canEdit;
  const { width } = useWindowDimensions();
  const { me, partner, canEdit } = people;
  const { mine, theirs } = data;
  const nothing = !mine && !theirs;
  const planMine = !mine && canEdit;
  const planTheirs = !!partner && !theirs && canEdit;
  const trips = [...data.myTrips, ...data.theirTrips];
  // Positions follow the design's 390-wide pop-up, so the cards sit over the band as drawn there.
  // As wide as the screen allows; the paws reach in from the screen's right edge.
  const frame = Math.min(width, 480);
  const cardWidth = frame - 2 * INSET;
  const theirWidth = planTheirs ? 196 : 146;
  const mineTop = planMine ? 68 : 78;
  const theirTop = planMine ? 222 : 202;
  // Android's back button closes the day, as it would a system dialog.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (picking) setPicking(false);
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose, picking]);

  const height = partner ? theirTop + (planTheirs ? 94 : 80) + 28 : mineTop + (planMine ? 140 : 104) + 28;

  return (
    // A layer over the screen, not a Modal: on Android a Modal opens a new window, which made the
    // day appear noticeably after the tap. Shown at once, with no fade.
    <View style={styles.layer}>
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          accessibilityRole="button"
          accessibilityLabel={t('closeDay')}
          onPress={onClose}
        />
        {/* One modal group, so VoiceOver reaches the shopping card too. */}
        <View style={styles.content} accessibilityViewIsModal>
          <View style={{ width: frame, height: !canEdit && nothing ? 130 : height }} accessibilityLabel={longDate(day)}>
            <View style={styles.card}>
              {!(!canEdit && nothing) && (
                <View style={[styles.cloth, { backgroundColor: colors.selected }]}>
                  <View style={[styles.clothLine, { backgroundColor: colors.clothLine, top: 7 }]} />
                  <View style={[styles.clothLine, { backgroundColor: colors.clothLine, top: 83 }]} />
                </View>
              )}
            </View>
            <View style={styles.heading}>
              {/* The date sits on the same colour as its circle on the calendar. */}
              {canColor ? (
                <Tap
                  accessibilityRole="button"
                  accessibilityLabel={`${shortDate(day)}, ${t('backgroundColor')}`}
                  accessibilityState={{ expanded: picking }}
                  onPress={() => setPicking((v) => !v)}
                  shadeRadius={17}
                  style={styles.titleTap}
                >
                  <Text accessibilityRole="header" style={[styles.title, styles.titleInTap, dayColor(me, data.mine)]}>
                    {shortDate(day)}
                  </Text>
                </Tap>
              ) : (
                <Text accessibilityRole="header" style={[styles.title, dayColor(me, data.mine)]}>
                  {shortDate(day)}
                </Text>
              )}
              <Tap accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose} style={styles.close}>
                <CloseIcon size={22} color={colors.ink} />
              </Tap>
            </View>

            {picking && data.mine && (
              <View style={styles.palette}>
                <ColorPicker
                  owner={me}
                  value={data.mine.backgroundColor}
                  onPick={(color) => {
                    setPicking(false);
                    if (data.mine && color !== data.mine.backgroundColor) props.onColor(data.mine, color);
                  }}
                  style={styles.paletteRow}
                />
              </View>
            )}
            {!canEdit && nothing ? (
              <Text style={[styles.quiet, styles.nothing]}>{t('nothingThisDay')}</Text>
            ) : (
              <>
                {(mine || planMine) && (
                  <View style={[styles.mineSpot, { top: mineTop, width: cardWidth - 78 }]}>
                    {mine ? (
                      <MealCard
                        key={mine.id}
                        person={me}
                        meal={mine}
                        big
                        canEdit={canEdit}
                        onPress={() => onOpenMeal(mine)}
                        onDelete={() => onDeleteMeal(mine)}
                      />
                    ) : (
                      <PlanCard person={me} big onPlan={(type) => onPlan(me, type)} />
                    )}
                  </View>
                )}
                {partner && (theirs || planTheirs) && (
                  <View style={[styles.theirSpot, { top: theirTop, width: theirWidth }]}>
                    {theirs ? (
                      <MealCard
                        key={theirs.id}
                        person={partner}
                        meal={theirs}
                        canEdit={canEdit}
                        onPress={() => onOpenMeal(theirs)}
                        onDelete={() => onDeleteMeal(theirs)}
                      />
                    ) : (
                      <PlanCard person={partner} onPlan={(type) => onPlan(partner, type)} />
                    )}
                  </View>
                )}
                {partner && (theirs || planTheirs) && (
                  // From just inside the card's right end to the edge of the screen.
                  <Paws top={theirTop + (planTheirs ? 11 : 4)} width={THEIR_RIGHT + 14} color={partner.dot} />
                )}
                {partner && !theirs && !canEdit && (
                  <Text style={[styles.quiet, styles.notYet]}>{t('theyHaventPlanned', { name: partner.name })}</Text>
                )}
              </>
            )}
          </View>

          {trips.length > 0 && (
            <View style={[styles.trips, { width: cardWidth }]} accessibilityLabel={t('shoppingThisDay')}>
              {trips.map((trip) => {
                const mineTrip = trip.ownerUid === me.uid;
                const name = trip.name.trim() || t('newTripName');
                const owner = mineTrip ? me : partner;
                return (
                  <Tap
                    key={trip.id}
                    shadeRadius={22}
                    accessibilityRole="button"
                    accessibilityLabel={`${owner?.name ?? ''}: ${name}, ${t('todosTab')}`}
                    onPress={() => onOpenTrip(trip)}
                    style={[styles.trip, trips.length > 2 && styles.tripSmall]}
                  >
                    {/* Each person's own colour, as chosen in Settings and shown on the calendar. */}
                    <View
                      style={[
                        styles.bag,
                        mineTrip ? styles.myBag : styles.theirBag,
                        { backgroundColor: owner?.dot ?? colors.partner },
                      ]}
                    >
                      <BagIcon size={mineTrip ? 24 : 18} color={owner?.dotInk ?? colors.ink} strokeWidth={2} />
                    </View>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.tripName,
                        !mineTrip && styles.tripNameTheirs,
                        trips.length > 2 && styles.tripNameSmall,
                        cjkText(name),
                      ]}
                    >
                      {name}
                    </Text>
                  </Tap>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

// The design's double ring: a ring in the person's colour, then a thin line inside it.
function Ring({
  person,
  big,
  plan,
  children,
}: {
  person: Person;
  big?: boolean;
  plan?: boolean;
  children: React.ReactNode;
}) {
  const size = big ? (plan ? styles.bigPlan : styles.bigMeal) : plan ? styles.smallPlan : styles.smallMeal;
  return (
    <View style={[styles.ring, size, { borderRadius: big ? 28 : 22 }]}>
      <View style={[styles.ringColor, { borderColor: person.dot, borderRadius: big ? 23 : 17 }]}>
        <View
          style={[styles.ringLine, big ? styles.ringLineBig : styles.ringLineSmall, { borderRadius: big ? 14 : 11 }]}
        >
          {children}
        </View>
      </View>
    </View>
  );
}

type MealCardProps = {
  person: Person;
  meal: Meal;
  big?: boolean;
  canEdit: boolean;
  onPress: () => void;
  onDelete: () => void;
};

// Push the card sideways off the table to delete the meal; screen readers get a Delete action.
function MealCard({ person, meal, big, canEdit, onPress, onDelete }: MealCardProps) {
  const title = useMealTitle()(meal);
  const badge = big ? 40 : 30;
  const deleteLabel = t('deleteMealOf', { name: person.name });
  return (
    <SwipeOff
      enabled={canEdit}
      label={t('delete')}
      onSwiped={onDelete}
      style={big ? styles.stretch : styles.alignStart}
    >
      <Tap
        shadeRadius={big ? 28 : 22}
        accessibilityRole="button"
        accessibilityLabel={`${person.name}: ${mealLabel(title, typeLabel(meal.type))}`}
        accessibilityActions={canEdit ? [{ name: 'delete', label: deleteLabel }] : undefined}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete()}
        onPress={onPress}
      >
        <Ring person={person} big={big}>
          <Text numberOfLines={2} style={[styles.mealTitle, !big && styles.mealTitleSmall, cjkText(title)]}>
            {title}
          </Text>
        </Ring>
        <View
          style={[
            styles.badge,
            {
              width: badge,
              height: badge,
              borderRadius: badge / 2,
              borderColor: person.dot,
              left: big ? -10 : -9,
              top: big ? -10 : -9,
            },
          ]}
        >
          <MealTypeIcon type={meal.type} size={big ? 24 : 18} color={mealTypeLook[meal.type].line} strokeWidth={2} />
        </View>
      </Tap>
    </SwipeOff>
  );
}

function PlanCard({ person, big, onPlan }: { person: Person; big?: boolean; onPlan: (type: MealType) => void }) {
  const heading = big ? t('planYourMeal') : t('planTheirMeal', { name: person.name });
  return (
    <View style={big ? styles.stretch : styles.alignStart}>
      <Ring person={person} big={big} plan>
        <Text style={[styles.planTitle, !big && styles.planTitleSmall]}>{heading}</Text>
        <View style={styles.types}>
          {TYPES.map((type) => (
            <Tap
              key={type}
              shade={false}
              scale={press.deepScale}
              accessibilityRole="button"
              accessibilityLabel={`${heading}: ${typeLabel(type)}`}
              onPress={() => onPlan(type)}
              style={big ? styles.typeBig : styles.typeSmall}
            >
              {(pressed) => (
                // Only the circle darkens, not the whole square around it.
                <View
                  style={[
                    [styles.typeCircle, { backgroundColor: colors.page }],
                    big ? styles.typeCircleBig : styles.typeCircleSmall,
                  ]}
                >
                  {pressed && <View style={styles.typeShade} />}
                  <MealTypeIcon type={type} size={big ? 26 : 22} color={mealTypeLook[type].line} strokeWidth={2} />
                </View>
              )}
            </Tap>
          ))}
        </View>
      </Ring>
    </View>
  );
}

const shadow = {
  shadowColor: colors.shadowRaised,
  shadowOpacity: 0.3,
  shadowRadius: 15,
  shadowOffset: { width: 0, height: 14 },
  elevation: 12,
};

// Your meal's colour, as the date's circle shows it (white by default, which blends into the card).
const dayColor = (me: Person, meal?: Meal) => ({ backgroundColor: meal ? fillOf(me, meal.backgroundColor) : colors.card });

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10, elevation: 10 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { alignItems: 'center', gap: 10 },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  card: {
    position: 'absolute',
    left: INSET,
    right: INSET,
    top: 0,
    bottom: 0,
    borderRadius: 32,
    backgroundColor: colors.card,
    overflow: 'hidden',
    ...shadow,
  },
  heading: {
    position: 'absolute',
    left: INSET + 28,
    right: INSET + 16,
    top: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    marginLeft: -12,
    paddingTop: 4,
    paddingHorizontal: 12,
    borderRadius: 17,
    overflow: 'hidden',
    fontFamily: fonts.displayBold,
    fontSize: 25,
    lineHeight: 30,
    color: colors.ink,
  },
  titleTap: { marginLeft: -12, borderRadius: 17 },
  titleInTap: { marginLeft: 0 },
  // The day's colours, floating just under the date and over the cards.
  palette: {
    position: 'absolute',
    zIndex: 5,
    left: INSET + 16,
    top: 56,
    paddingHorizontal: 6,
    borderRadius: 26,
    backgroundColor: colors.card,
    ...shadow,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 14,
  },
  paletteRow: { marginRight: 0 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quiet: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.inkSoft,
  },
  nothing: { position: 'absolute', left: INSET + 28, right: INSET + 28, top: 72 },
  notYet: { position: 'absolute', right: INSET + 28, bottom: 24, fontSize: 14, lineHeight: 20 },
  // The table cloth band the cards sit on.
  cloth: { position: 'absolute', left: 0, right: 0, top: 134, height: 92, backgroundColor: colors.selected },
  clothLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: colors.clothLine },
  mineSpot: { position: 'absolute', zIndex: 2, left: INSET + 18 },
  theirSpot: { position: 'absolute', zIndex: 1, right: THEIR_RIGHT },
  alignStart: { alignSelf: 'flex-start' },
  stretch: { alignSelf: 'stretch' },
  ring: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 3,
    ...shadow,
    shadowOpacity: 0.2,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  bigMeal: { width: '100%', minHeight: 104 },
  bigPlan: { width: '100%', minHeight: 140 },
  smallMeal: { width: 146, minHeight: 80 },
  smallPlan: { width: 196, minHeight: 94 },
  ringColor: { flexGrow: 1, borderWidth: 2 },
  ringLine: {
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  ringLineBig: { margin: 7, paddingHorizontal: 10, paddingVertical: 6 },
  ringLineSmall: { margin: 4, paddingLeft: 8, paddingRight: 14, paddingVertical: 4 },
  badge: {
    position: 'absolute',
    borderWidth: 2,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  mealTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    lineHeight: 21,
    color: colors.ink,
    textAlign: 'center',
  },
  mealTitleSmall: { fontSize: 13, lineHeight: 16 },
  planTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
    textAlign: 'center',
  },
  planTitleSmall: { fontSize: 13, lineHeight: 17 },
  types: { flexDirection: 'row', alignSelf: 'stretch' },
  typeBig: {
    flex: 1,
    minWidth: 0,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeSmall: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeCircle: {
    backgroundColor: colors.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 30,
    backgroundColor: press.deepShade,
  },
  typeCircleBig: { width: 46, height: 46, borderRadius: 23 },
  typeCircleSmall: { width: 36, height: 36, borderRadius: 18 },
  trips: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 32,
    backgroundColor: colors.card,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    rowGap: 12,
    ...shadow,
  },
  trip: {
    width: '50%',
    minHeight: 44,
    paddingHorizontal: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  tripSmall: {
    width: '25%',
    flexDirection: 'column',
    justifyContent: 'flex-start',
    gap: 6,
  },
  bag: { alignItems: 'center', justifyContent: 'center' },
  myBag: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.me,
  },
  theirBag: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.partner,
  },
  tripName: {
    flexShrink: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    lineHeight: 19,
    color: colors.ink,
  },
  tripNameTheirs: { fontFamily: fonts.body, color: colors.inkSoft },
  tripNameSmall: { fontSize: 13, lineHeight: 16, textAlign: 'center' },
});
