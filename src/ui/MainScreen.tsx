import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AuthUser } from '../auth/useAuthUser';
import {
  addItem,
  deleteMeal,
  deleteTrip,
  editMeal,
  editTrip,
  listenMeals,
  listenTrips,
  mealId,
  planMeal,
  removeItem,
  setItemDone,
  startTrip,
  type CalendarContext,
} from '../data';
import type { MealType } from '../model/mealPlan';
import { firestore } from '../firebase';
import { CalendarScreen } from './calendar/CalendarScreen';
import { Tap } from './components/Tap';
import { DayPopup } from './calendar/DayPopup';
import { MealListScreen } from './list/MealListScreen';
import { ShoppingScreen } from './shopping/ShoppingScreen';
import { TripListScreen } from './shopping/TripListScreen';
import { useDayData } from './calendar/useDayData';
import { dateKey, parseKey, shortDate, todayKey } from './dates';
import { t } from './i18n';
import { PlusIcon } from './icons';
import { buildPeople, type Person } from './people';
import { colors, fonts } from './theme';
import { useCalendarMembers } from './useCalendarMembers';
import { useListing } from './useListing';

type Tab = 'calendar' | 'shopping';

const NAV_HEIGHT = 64;

type MainScreenProps = {
  user: AuthUser;
  calendarId: string;
  onSignOut: () => void;
};

export function MainScreen({ user, calendarId, onSignOut }: MainScreenProps) {
  const insets = useSafeAreaInsets();
  const ctx = useMemo<CalendarContext>(() => ({ db: firestore, calendarId, uid: user.uid }), [calendarId, user.uid]);
  const members = useCalendarMembers(firestore, calendarId);
  const people = useMemo(() => buildPeople(members, user), [members, user]);
  const meals = useListing(ctx, listenMeals);
  const trips = useListing(ctx, listenTrips);
  const [tab, setTab] = useState<Tab>('calendar');
  const navSpace = NAV_HEIGHT + Math.max(insets.bottom, 20);

  const dayData = useDayData(meals.docs, trips.docs, people);
  const [openDay, setOpenDay] = useState<string | null>(null);
  // The meal whose list is open, by document id. It stays open while the meal exists.
  const [openList, setOpenList] = useState<string | null>(null);
  const openMeal = openList ? meals.docs.find((m) => m.id === openList) : undefined;

  // From the Today card: a planned meal opens its list, an empty one opens the day to plan it.
  const mealIds = useRef(new Set<string>());
  mealIds.current = new Set(meals.docs.map((m) => m.id));
  const openMealDay = useCallback((key: string, person: Person) => {
    setOpenDay(key);
    const id = mealId(key, person.uid);
    if (mealIds.current.has(id)) setOpenList(id);
  }, []);
  const closeDay = useCallback(() => {
    setOpenDay(null);
    setOpenList(null);
    setOpenTripId(null);
  }, []);
  const closeList = useCallback(() => setOpenList(null), []);

  // The trip whose list is open, by document id: from the shopping tab, or from a day.
  const [openTripId, setOpenTripId] = useState<string | null>(null);
  const openTrip = openTripId ? trips.docs.find((trip) => trip.id === openTripId) : undefined;
  const closeTrip = useCallback(() => setOpenTripId(null), []);
  const openTripById = useCallback((trip: { id: string }) => setOpenTripId(trip.id), []);

  // Every write is left to finish on its own, also offline; only a refusal interrupts (ADR-0003).
  const notSaved = () => Alert.alert(t('notSaved'), undefined, [{ text: t('ok') }]);

  // While a day or a trip is open, screen readers stay inside it.
  const behind =
    openDay || openTripId
      ? ({ importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const)
      : {};

  // The meal shows at once from the local copy, and its list opens to fill in, as in the design.
  const plan = (day: string, owner: Person, type: MealType) => {
    planMeal(ctx, { date: day, type, ownerUid: owner.uid }).catch(notSaved);
    setOpenList(mealId(day, owner.uid));
  };

  // The + button: the first day from today that you have not planned yet.
  const nextFreeDay = () => {
    const mealIds = new Set(meals.docs.map((m) => m.id));
    const day = parseKey(todayKey());
    for (let i = 0; i < 366 && mealIds.has(mealId(dateKey(day), user.uid)); i++) day.setDate(day.getDate() + 1);
    return dateKey(day);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 4 }]}>
      <View {...behind} style={styles.body}>
        {tab === 'calendar' ? (
          <CalendarScreen
            today={todayKey()}
            people={people}
            meals={meals.docs}
            trips={trips.docs}
            bottomSpace={navSpace}
            onPickDay={setOpenDay}
            onOpenMeal={openMealDay}
            onSignOut={onSignOut}
            header={null}
          />
        ) : (
          <ShoppingScreen
            people={people}
            trips={trips.docs}
            bottomSpace={navSpace}
            onOpenTrip={openTripById}
            onSignOut={onSignOut}
          />
        )}
      </View>
      <View {...behind} style={[styles.nav, { height: navSpace, paddingBottom: Math.max(insets.bottom, 20) }]}>
        <TabButton label={t('calendarTab')} selected={tab === 'calendar'} onPress={() => setTab('calendar')} />
        {people.canEdit && (
          <Tap
            accessibilityRole="button"
            accessibilityLabel={tab === 'calendar' ? t('planNextFreeDay') : t('newShoppingTrip')}
            onPress={() => {
              if (tab === 'calendar') setOpenDay(nextFreeDay());
              // A new trip opens at once to fill in; it has no date until you add one.
              else {
                const trip = startTrip(ctx);
                trip.saved.catch(notSaved);
                setOpenTripId(trip.id);
              }
            }}
            style={styles.add}
          >
            <PlusIcon size={26} color={colors.onDark} />
          </Tap>
        )}
        <TabButton label={t('shoppingTab')} selected={tab === 'shopping'} onPress={() => setTab('shopping')} />
      </View>
      {openDay && !openMeal && !openTrip && (
        <DayPopup
          day={openDay}
          people={people}
          data={dayData(openDay)}
          onClose={closeDay}
          onPlan={(owner, type) => plan(openDay, owner, type)}
          onOpenMeal={(meal) => setOpenList(meal.id)}
          onOpenTrip={openTripById}
        />
      )}
      {openMeal && (
        <MealListScreen
          meal={openMeal}
          owner={openMeal.ownerUid === people.me.uid || !people.partner ? people.me : people.partner}
          mine={openMeal.ownerUid === people.me.uid}
          canEdit={people.canEdit}
          backLabel={shortDate(openMeal.date)}
          onBack={closeList}
          onRename={(name) => editMeal(ctx, openMeal.id, { name }).catch(notSaved)}
          onType={(type) => editMeal(ctx, openMeal.id, { type }).catch(notSaved)}
          onColor={(backgroundColor) => editMeal(ctx, openMeal.id, { backgroundColor }).catch(notSaved)}
          onAdd={(text) => addItem(ctx, { kind: 'meals', id: openMeal.id }, text).saved.catch(notSaved)}
          onToggle={(itemId, done) =>
            setItemDone(ctx, { kind: 'meals', id: openMeal.id }, itemId, done).catch(notSaved)
          }
          onRemove={(itemId) => removeItem(ctx, { kind: 'meals', id: openMeal.id }, itemId).catch(notSaved)}
          onDelete={() => {
            deleteMeal(ctx, openMeal.id).catch(notSaved);
            setOpenList(null);
          }}
        />
      )}
      {openTrip && (
        <TripListScreen
          trip={openTrip}
          owner={openTrip.ownerUid === people.me.uid || !people.partner ? people.me : people.partner}
          mine={openTrip.ownerUid === people.me.uid}
          canEdit={people.canEdit}
          backLabel={openDay ? shortDate(openDay) : t('shoppingTab')}
          onBack={closeTrip}
          onRename={(name) => editTrip(ctx, openTrip.id, { name }).catch(notSaved)}
          onDate={(date) => editTrip(ctx, openTrip.id, { date }).catch(notSaved)}
          onAdd={(text) => addItem(ctx, { kind: 'trips', id: openTrip.id }, text).saved.catch(notSaved)}
          onToggle={(itemId, done) =>
            setItemDone(ctx, { kind: 'trips', id: openTrip.id }, itemId, done).catch(notSaved)
          }
          onRemove={(itemId) => removeItem(ctx, { kind: 'trips', id: openTrip.id }, itemId).catch(notSaved)}
          onDelete={() => {
            deleteTrip(ctx, openTrip.id).catch(notSaved);
            setOpenTripId(null);
          }}
        />
      )}
    </View>
  );
}

function TabButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Tap
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tab, selected && styles.tabSelected]}
    >
      <Text style={styles.tabText}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  body: { flex: 1 },
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    paddingHorizontal: 28,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: '#D9E5E2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tab: {
    width: 104,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabSelected: { backgroundColor: colors.selected },
  tabText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  add: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.inkSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
