// Data layer for calendars, meals and shopping trips (ADR-0003, ADR-0004). No UI here.
//
// Writes return a promise that settles when the server accepts or rejects them. Offline it stays
// pending until reconnection, so do not await it in UI code; .catch() it to show
// "this change was not saved" (ADR-0003).
//
// listenMeals and listenTrips report the sync state of their list (ADR-0009):
// - upToDate: the server has confirmed everything right now. The sync-status bar stays quiet.
// - lastSyncedAt: when the list was last up to date on this phone, kept across restarts, null if
//   never. When not upToDate the bar shows 「上次同步 HH:mm」, or 「還沒同步過」 for null. Combine
//   meals and trips: up to date only if both are, with the older of the two times.
// - downloaded: lastSyncedAt !== null. While false, show an empty day as "not downloaded yet",
//   not "nothing planned".
// - serverConfirmed: this listener has heard from the server since it started.
//
// listenLook reports the shared look (meal-type icons and colors, list tints) with the defaults
// filled in. listenPersonalSettings reports the user's own settings, which follow their account, and
// resolveThemeColors turns their theme colors into the colors to draw (ADR-0005).
//
// listenCalendar reports the calendar's members and the signed-in user's role; pass the role to
// can() in src/calendar/permissions.ts to decide what the UI offers (ADR-0004).
//
// removedCalendarsFor keeps the calendars the user was removed from, for useRemovedCalendars (the
// one-time notice); readRemovedCalendar reads what was downloaded of one, read-only, from the cache
// (ADR-0008).
export type { CalendarContext, ListKind } from './context';
export { addItem, removeItem, setItemDone, type ListRef } from './items';
export type { Listing } from './lists';
export { deleteMeal, editMeal, listenMeals, mealId, planMeal, type MealEdit, type PlanMeal } from './meals';
export { mealsByDay, type MealsByDay } from './mealsByDay';
export { deleteTrip, editTrip, listenTrips, startTrip, type StartTrip, type TripEdit } from './trips';
export {
  createMyCalendar,
  findMyCalendarsOnServer,
  firestoreCalendarDeps,
  listenMyCalendarsKeepingRemovals,
  firestoreListenCalendar,
  listenCalendar,
  listenMyCalendars,
  reopenMyCalendar,
} from './calendars';
export {
  acceptInvite,
  cancelInvite,
  findInviteByCode,
  findMyInvitesOnServer,
  inviteByEmail,
  inviteId,
  listenCalendarInvites,
  listenMyInvites,
  listenPendingInvite,
  normalizeEmail,
  type PendingInvite,
} from './invites';
export {
  changeMemberRole,
  leaveCalendar,
  renameMe,
  replaceMyListColors,
  setMyListColor,
  setMyPicture,
  stopSharing,
} from './memberChanges';
export {
  clearRemovedCalendars,
  readRemovedCalendar,
  removedCalendarsFor,
  type ReadOnlyCalendar,
} from './removedCalendars';
export { OwnCalendarSharedError, switchToInvitedCalendar, type CurrentCalendar } from './switchCalendar';
export {
  DEFAULT_LOOK,
  LIST_COLORS,
  COLOR1_FILL,
  isHexColor,
  listColorHex,
  listenLook,
  readLook,
  resetLook,
  setListColor,
  setTypeColor,
  setTypeIcon,
  type Look,
  type LookListing,
} from './look';
export {
  DEFAULT_BACKGROUND,
  DEFAULT_MEMBER_COLORS,
  DEFAULT_MY_COLOR,
  resolveThemeColors,
  type ThemeColors,
} from './themeColors';
export {
  DEFAULT_PERSONAL_SETTINGS,
  listenPersonalSettings,
  replaceThemeColors,
  setBackground,
  setMemberColor,
  setShowTypeNames,
  type PersonalSettings,
} from './personalSettings';
