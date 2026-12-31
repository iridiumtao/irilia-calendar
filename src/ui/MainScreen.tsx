import { uuid } from 'expo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { refreshEmailVerified, resendVerification, verificationRetryAfterMs } from '../auth/firebaseAuthService';
import type { AuthUser } from '../auth/useAuthUser';
import {
  addItem,
  cancelInvite,
  changeMemberRole,
  deleteMeal,
  deleteTrip,
  editMeal,
  editTrip,
  findInviteByCode,
  inviteByEmail,
  leaveCalendar,
  listenMeals,
  listenTrips,
  mealId,
  planMeal,
  removeItem,
  renameMe,
  setItemDone,
  startTrip,
  replaceMyListColors,
  setMyListColor,
  setMyPicture,
  stopSharing,
  firestoreListenCalendar,
  type CalendarContext,
  type PendingInvite,
} from '../data';
import { replaceLook, resetLook, setTypeName, setTypeColor, setTypeIcon, type Look } from '../data/look';
import type { ThemeColors } from '../data/themeColors';
import { SettingsScreen } from './settings/SettingsScreen';
import { LicensesScreen } from './settings/LicensesScreen';
import { SupportScreen } from './settings/SupportScreen';
import { formatInviteCode, inviteCodeFrom } from '../model/inviteCode';
import { Role, type HexColor, type InviteEntry, type ListColor, type MealType } from '../model/mealPlan';
import { can } from '../calendar/permissions';
import { useCalendar } from '../calendar/useCalendar';
import { useMyNameInCalendar } from '../calendar/useMyNameInCalendar';
import { firestore } from '../firebase';
import { CalendarScreen } from './calendar/CalendarScreen';
import { Tap } from './components/Tap';
import { DayPopup } from './calendar/DayPopup';
import { MealListScreen } from './list/MealListScreen';
import { TodosScreen } from './todos/TodosScreen';
import { NewTripButton } from './todos/NewTripButton';
import { TripListScreen } from './todos/TripListScreen';
import { useDayData } from './calendar/useDayData';
import { shortDate, todayKey } from './dates';
import { t } from './i18n';
import { buildPeople, nameForOthers, ShowTypeNames, typeName, type Person } from './people';
import { applyBackground, applyLook, colors, fonts } from './theme';
import { DEFAULT_BACKGROUND } from '../model/appearanceDefaults';
import { typeIcon } from './icons';
import { MembersScreen } from './members/MembersScreen';
import { syncText } from './members/syncText';
import { sendInvite } from './members/sendInvite';
import { usePendingInvite } from './members/usePendingInvite';
import { useListing } from './useListing';
import { useLook } from './settings/useLook';
import { inviteShareText } from './appLinks';
import { InviteCard, SwitchDialog, type SwitchFrom } from './invites/SwitchInvite';
import { useSwitchInvites } from './invites/useSwitchInvites';
import type { VerifyLink } from './components/VerifyNotice';
import { UndoToast } from './components/UndoToast';
import { useUndoableDelete } from './useUndoableDelete';

const NO_MEMBERS: never[] = [];
const verifyLink: VerifyLink = {
  resend: () => resendVerification(),
  retryAfterMs: () => verificationRetryAfterMs(),
};

const findByCode = (code: string) => findInviteByCode(firestore, code);

// One listen function for the app's lifetime, as useCalendar asks.
const listenCalendar = firestoreListenCalendar(firestore);

type Tab = 'calendar' | 'todos';

const NAV_HEIGHT = 64;

type MainScreenProps = {
  user: AuthUser;
  calendarId: string;
  onSignOut: () => void;
  onCreateAccount: () => void; // offered to a guest only
};

export function MainScreen({ user, calendarId, onSignOut, onCreateAccount }: MainScreenProps) {
  const insets = useSafeAreaInsets();
  const ctx = useMemo<CalendarContext>(() => ({ db: firestore, calendarId, uid: user.uid }), [calendarId, user.uid]);
  const calendar = useCalendar(listenCalendar, calendarId, user.uid);
  const info = calendar.status === 'ready' ? calendar.calendar : null;
  const rename = useCallback((name: string) => renameMe(ctx, name), [ctx]);
  useMyNameInCalendar(info?.members.find((m) => m.uid === user.uid)?.name, user.displayName, rename);
  const look = useLook(ctx, info?.members ?? NO_MEMBERS);
  const { memberColor } = look;
  applyLook(look.look);
  for (const type of Object.keys(typeIcon) as MealType[]) {
    typeIcon[type] = look.look.types[type].icon;
    typeName[type] = look.look.types[type].name;
  }
  // Before drawing, so every screen uses your background and the colours drawn from it.
  applyBackground(look.background);
  // Signed out, the welcome and sign-in screens use the design's own colours again.
  useEffect(() => () => applyBackground(DEFAULT_BACKGROUND), []);
  const sharedListColors = look.look.listColors;
  const people = useMemo(
    () => buildPeople(info, user, memberColor, sharedListColors),
    [info, user, memberColor, sharedListColors],
  );
  const undoable = useUndoableDelete();
  const hidden = undoable.hidden;
  // What is waiting to be deleted is already gone from every screen.
  const listedMeals = useListing(ctx, listenMeals);
  const listedTrips = useListing(ctx, listenTrips);
  const meals = useMemo(() => withoutHidden(listedMeals, 'meal', hidden), [listedMeals, hidden]);
  const trips = useMemo(() => withoutHidden(listedTrips, 'trip', hidden), [listedTrips, hidden]);
  const [tab, setTab] = useState<Tab>('calendar');
  const navSpace = NAV_HEIGHT + Math.max(insets.bottom, 20);

  const dayData = useDayData(meals.docs, trips.docs, people);
  const [openDay, setOpenDay] = useState<string | null>(null);
  // The meal whose list is open, by document id. It stays open while the meal exists.
  const [openList, setOpenList] = useState<string | null>(null);
  const openMeal = withoutHiddenItem(openList ? meals.docs.find((m) => m.id === openList) : undefined, hidden);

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
  const openTrip = withoutHiddenItem(
    openTripId ? trips.docs.find((trip) => trip.id === openTripId) : undefined,
    hidden,
  );
  const closeTrip = useCallback(() => setOpenTripId(null), []);
  const openTripById = useCallback((trip: { id: string }) => setOpenTripId(trip.id), []);

  // "Who's at the table", from the avatars.
  const [membersOpen, setMembersOpen] = useState(false);
  const openMembers = useCallback(() => setMembersOpen(true), []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Stable, so settings keeps its place below a dialog opened over it when Android's back is pressed.
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  // What “Back to the original look” replaced, for Undo.
  const beforeReset = useRef<{
    ctx: CalendarContext;
    shared: Look | null;
    saved: ThemeColors;
    myListColors: Partial<Record<ListColor, HexColor>>;
  } | null>(null);
  const canEditLook = can(people.myRole, 'editLook');
  const closeMembers = useCallback(() => setMembersOpen(false), []);
  const owner = people.myRole === Role.Owner;
  const pendingInvite = usePendingInvite(calendarId, membersOpen && owner);

  // An invite while already in a calendar (#17 case C). "Not now" hides it until the app opens again.
  const switchInvites = useSwitchInvites(user, {
    calendarId,
    myRole: people.myRole,
    memberCount: info?.members.length ?? 0,
    myName: nameForOthers(user, people),
  });
  const [laterIds, setLaterIds] = useState<string[]>([]);
  // The invite the dialog is about, kept while switching: the write shows locally first, so the invite
  // leaves the live list before the server answers, and comes back if the server refuses.
  const [switchInvite, setSwitchInvite] = useState<InviteEntry | null>(null);
  const shownInvite = info ? switchInvites.invites.find((invite) => !laterIds.includes(invite.id)) : undefined;
  const switchFrom: SwitchFrom = !people.myRole
    ? null
    : !owner
      ? 'member'
      : (info?.members.length ?? 0) > 1
        ? 'shared'
        : 'own';
  const shownInviteId = shownInvite?.id;
  const inviteBanner = useMemo(
    () =>
      shownInvite ? (
        <InviteCard
          invite={shownInvite}
          onLook={() => setSwitchInvite(shownInvite)}
          onLater={() => setLaterIds((ids) => [...ids, shownInvite.id])}
        />
      ) : null,
    // By id, so the memoised calendar isn't redrawn on every render.
    [shownInviteId, shownInvite?.invitedByEmail],
  );
  const closeSwitch = useCallback(() => setSwitchInvite(null), []);

  // Android's back from the Shopping tab goes to the Calendar, as tabs do, instead of leaving the
  // app. Open pages and pop-ups handle back themselves first; returning false passes it on.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'todos' || openDay || openList || openTripId || membersOpen) return false;
      setTab('calendar');
      return true;
    });
    return () => sub.remove();
  }, [tab, openDay, openList, openTripId, membersOpen]);

  // Every write is left to finish on its own, also offline; only a refusal interrupts (ADR-0003).
  const notSaved = (error?: unknown) => {
    if (__DEV__) console.warn('not saved', (error as { code?: string })?.code ?? error);
    Alert.alert(t('notSaved'), undefined, [{ text: t('ok') }]);
  };

  // Irilia sends no email (ADR-0006), so the owner passes the invite on through the phone's share
  // sheet, which also offers Copy. Closing it without sharing is fine; the invite is saved either way.
  const shareInvite = ({ email, code }: PendingInvite) => {
    const message = code
      ? t('inviteMessageCode', { email, code: formatInviteCode(code) })
      : t('inviteMessage', { email });
    Share.share({ message: inviteShareText(message) }).catch(() => {});
  };

  // While a day, a trip or the sharing page is open, screen readers stay inside it.
  const behind =
    openDay || openTripId || membersOpen || switchInvite
      ? ({ importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const)
      : {};

  // Deletes wait a few seconds for Undo before they are written.
  const removeMeal = (id: string) =>
    undoable.remove(`meal:${id}`, 'mealDeleted', () => deleteMeal(ctx, id).catch(notSaved));
  const removeTrip = (id: string) =>
    undoable.remove(`trip:${id}`, 'tripDeleted', () => deleteTrip(ctx, id).catch(notSaved));
  const removeListItem = (kind: 'meals' | 'trips', id: string, itemId: string) =>
    undoable.remove(`item:${id}:${itemId}`, 'itemRemoved', () =>
      removeItem(ctx, { kind, id }, itemId).catch(notSaved),
    );
  const toast = undoable.text && <UndoToast text={t(undoable.text)} onUndo={undoable.undo} style={{ bottom: 8 }} />;

  // The meal shows at once from the local copy, and its list opens to fill in, as in the design.
  // A plan deleted moments ago on that day is saved as deleted first, so it can't delete this one.
  const plan = (day: string, owner: Person, type: MealType) => {
    undoable.flush();
    planMeal(ctx, { date: day, type, ownerUid: owner.uid }).catch(notSaved);
    setOpenList(mealId(day, owner.uid));
  };

  // A new trip opens at once to fill in. From the Shopping tab it has no date until one is added;
  // from a day it is on that day, so it shows there when you come back.
  const newTrip = (owner: Person, date?: string) => {
    const trip = startTrip(ctx, { ownerUid: owner.uid, date });
    trip.saved.catch(notSaved);
    setOpenTripId(trip.id);
  };

  return (
    // Every plan title below reads whether unnamed plans show their type (Settings, only for you).
    <ShowTypeNames.Provider value={look.showTypeNames}>
      <View
        style={[
          styles.screen,
          {
            backgroundColor: look.background,
            paddingTop: insets.top + 4,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <View {...behind} style={styles.body}>
          {tab === 'calendar' ? (
            <CalendarScreen
              today={todayKey()}
              people={people}
              look={look.look}
              background={look.background}
              meals={meals.docs}
              trips={trips.docs}
              bottomSpace={navSpace}
              onPickDay={setOpenDay}
              onOpenMeal={openMealDay}
              onOpenTrip={openTripById}
              onOpenMembers={openMembers}
              header={null}
              banner={inviteBanner}
            />
          ) : (
            <TodosScreen
              people={people}
              trips={trips.docs}
              bottomSpace={navSpace}
              onOpenTrip={openTripById}
              onDeleteTrip={(trip) => removeTrip(trip.id)}
              onOpenMembers={openMembers}
            />
          )}
        </View>
        <View {...behind} style={[styles.nav, { height: navSpace, paddingBottom: Math.max(insets.bottom, 20) }]}>
          <TabButton label={t('calendarTab')} selected={tab === 'calendar'} onPress={() => setTab('calendar')} />
          <TabButton label={t('todosTab')} selected={tab === 'todos'} onPress={() => setTab('todos')} />
        </View>
        {tab === 'todos' && people.canEdit && !openTripId && (
          <NewTripButton people={people} bottom={navSpace + 16} onStart={newTrip} />
        )}
        {openDay && !openMeal && !openTrip && (
          <DayPopup
            day={openDay}
            people={people}
            data={dayData(openDay)}
            onClose={closeDay}
            onPlan={(owner, type) => plan(openDay, owner, type)}
            onOpenMeal={(meal) => setOpenList(meal.id)}
            onDeleteMeal={(meal) => removeMeal(meal.id)}
            onColor={(meal, backgroundColor) => editMeal(ctx, meal.id, { backgroundColor }).catch(notSaved)}
            onOpenTrip={openTripById}
          />
        )}
        {openDay && !openMeal && !openTrip && people.canEdit && (
          // The Shopping tab's +, in the same place, over the day.
          <View style={styles.overDay} pointerEvents="box-none">
            <NewTripButton people={people} bottom={navSpace + 16} onStart={(owner) => newTrip(owner, openDay)} />
          </View>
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
            onRemove={(itemId) => removeListItem('meals', openMeal.id, itemId)}
            toast={toast}
          />
        )}
        {openTrip && (
          <TripListScreen
            trip={openTrip}
            owner={openTrip.ownerUid === people.me.uid || !people.partner ? people.me : people.partner}
            mine={openTrip.ownerUid === people.me.uid}
            canEdit={people.canEdit}
            backLabel={openDay ? shortDate(openDay) : t('todosTab')}
            onBack={closeTrip}
            onRename={(name) => editTrip(ctx, openTrip.id, { name }).catch(notSaved)}
            onDate={(date) => editTrip(ctx, openTrip.id, { date }).catch(notSaved)}
            onAdd={(text) => addItem(ctx, { kind: 'trips', id: openTrip.id }, text).saved.catch(notSaved)}
            onToggle={(itemId, done) =>
              setItemDone(ctx, { kind: 'trips', id: openTrip.id }, itemId, done).catch(notSaved)
            }
            onRemove={(itemId) => removeListItem('trips', openTrip.id, itemId)}
            toast={toast}
            onDelete={() => {
              removeTrip(openTrip.id);
              setOpenTripId(null);
            }}
          />
        )}
        {membersOpen && (
          <MembersScreen
            people={people}
            myEmail={user.email}
            emailVerified={user.emailVerified}
            verifyLink={verifyLink}
            pendingInvite={pendingInvite}
            syncLine={syncText(listedMeals, listedTrips)}
            onBack={closeMembers}
            onOpenSettings={() => setSettingsOpen(true)}
            onCreateAccount={user.isGuest ? onCreateAccount : undefined}
            onInvite={(email) => {
              const ownerEmail = user.email;
              if (!ownerEmail) return;
              const code = inviteCodeFrom(uuid.v4());
              void sendInvite({
                ensureVerifiedEmail: refreshEmailVerified,
                invite: () => inviteByEmail(ctx, ownerEmail, email, Role.Editor, code),
              }).then((result) => {
                if (result === 'sent') {
                  shareInvite({ email, code });
                } else if (result === 'notVerified') {
                  // The form's own verify box (with resend and its countdown) shows now too, as the
                  // refresh updated the signed-in user.
                  Alert.alert(t('inviteVerifyFirst'), t('inviteVerifyFirstLine', { email: ownerEmail }), [
                    { text: t('ok') },
                  ]);
                } else if (result === 'failed') {
                  Alert.alert(t('inviteNotSent'), t('inviteNotSentLine'), [{ text: t('ok') }]);
                }
              });
            }}
            onCancelInvite={(email) => cancelInvite(firestore, calendarId, email).catch(notSaved)}
            onShareInvite={shareInvite}
            findInviteByCode={findByCode}
            onJoin={setSwitchInvite}
            onRole={(role) => people.partner && changeMemberRole(ctx, people.partner.uid, role).catch(notSaved)}
            onStopSharing={() => people.partner && stopSharing(ctx, people.partner.uid).catch(notSaved)}
            // Once the server confirms, the calendar gate opens your own calendar (or an invite).
            onLeave={() => leaveCalendar(ctx).catch(notSaved)}
          />
        )}
        {settingsOpen && (
          <SettingsScreen
            people={people}
            look={look.look}
            background={look.background}
            onBackground={(color) => look.setBackground(color).catch(notSaved)}
            onMemberColor={(uid, color) => look.setMemberColor(uid, color).catch(notSaved)}
            onPicture={(picture) => setMyPicture(ctx, picture).catch(notSaved)}
            onTypeColor={(type, color) => setTypeColor(ctx, type, color).catch(notSaved)}
            onTypeIcon={(type, icon) => setTypeIcon(ctx, look.look, type, icon).catch(notSaved)}
            onTypeName={(type, name) => setTypeName(ctx, type, name).catch(notSaved)}
            onListColor={(c, hex) => setMyListColor(ctx, c, hex).catch(notSaved)}
            showTypeNames={look.showTypeNames}
            onShowTypeNames={(on) => look.setShowTypeNames(on).catch(notSaved)}
            onReset={() => {
              const myListColors = info?.members.find((m) => m.uid === user.uid)?.listColors ?? {};
              beforeReset.current = { ctx, shared: canEditLook ? look.look : null, saved: look.saved, myListColors };
              if (canEditLook) resetLook(ctx).catch(notSaved);
              look.clearThemeColors().catch(notSaved);
              if (Object.keys(myListColors).length) replaceMyListColors(ctx, null).catch(notSaved);
            }}
            onUndoReset={() => {
              const before = beforeReset.current;
              if (!before || before.ctx !== ctx) return;
              beforeReset.current = null;
              look.restoreThemeColors(before.saved).catch(notSaved);
              if (Object.keys(before.myListColors).length) replaceMyListColors(ctx, before.myListColors).catch(notSaved);
              if (canEditLook && before.shared) replaceLook(ctx, before.shared).catch(notSaved);
            }}
            onOpenLicenses={() => setLicensesOpen(true)}
            onOpenSupport={() => setSupportOpen(true)}
            onSignOut={onSignOut}
            onCreateAccount={user.isGuest ? onCreateAccount : undefined}
            onBack={closeSettings}
          />
        )}
        {licensesOpen && <LicensesScreen background={look.background} onBack={() => setLicensesOpen(false)} />}
        {supportOpen && <SupportScreen background={look.background} onBack={() => setSupportOpen(false)} />}
        {toast && !openMeal && !openTrip && (
          <UndoToast
            text={t(undoable.text!)}
            onUndo={undoable.undo}
            // Above the tab bar, and above the + on the Shopping tab and on a day.
            style={{ bottom: navSpace + ((tab === 'todos' || openDay) && people.canEdit ? 84 : 12) }}
          />
        )}
        {switchInvite && (
          <SwitchDialog
            invite={switchInvite}
            from={switchFrom}
            myEmail={user.email}
            verifyLink={verifyLink}
            onSwitch={() => switchInvites.accept(switchInvite)}
            // One found by its code is not in the list of invites to this email.
            withdrawn={!switchInvite.code && !switchInvites.invites.some((invite) => invite.id === switchInvite.id)}
            onClose={closeSwitch}
          />
        )}
      </View>
    </ShowTypeNames.Provider>
  );
}

function withoutHidden<T extends { docs: { id: string }[] }>(listing: T, kind: string, hidden: string | null): T {
  if (!hidden?.startsWith(`${kind}:`)) return listing;
  return { ...listing, docs: listing.docs.filter((d) => `${kind}:${d.id}` !== hidden) };
}

// Hides the item waiting to be removed from the open list.
function withoutHiddenItem<T extends { id: string; items: Record<string, unknown> }>(
  list: T | undefined,
  hidden: string | null,
) {
  const prefix = list && `item:${list.id}:`;
  if (!list || !hidden?.startsWith(prefix!)) return list;
  const { [hidden.slice(prefix!.length)]: _, ...items } = list.items;
  return { ...list, items };
}

function TabButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Tap
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tab, selected && { backgroundColor: colors.selected }]}
    >
      <Text style={styles.tabText}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  body: { flex: 1 },
  overDay: { ...StyleSheet.absoluteFill, zIndex: 11, elevation: 11 }, // the day pop-up is at 10
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    paddingHorizontal: 28,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
  },
  tab: {
    width: 104,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
});
