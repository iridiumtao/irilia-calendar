// Data layer for meals and shopping trips (ADR-0003, ADR-0004). No UI here.
//
// Writes return a promise that settles when the server accepts or rejects them. Offline it stays
// pending until reconnection, so do not await it in UI code; .catch() it to show
// "this change was not saved" (ADR-0003).
//
// listenMeals and listenTrips report two different things (ADR-0001 S4.2):
// - downloaded: this list has reached this phone at least once, kept across restarts. While it
//   is false, show an empty day as "not downloaded yet", not "nothing planned".
// - serverConfirmed: this listener has heard from the server since it started. Use it for
//   "up to date" in the sync-status bar; after an offline restart it is false until online.
export type { CalendarContext, ListKind } from './context';
export { addItem, removeItem, setItemDone, type ListRef } from './items';
export type { Listing } from './lists';
export { deleteMeal, editMeal, listenMeals, mealId, planMeal, type MealEdit, type PlanMeal } from './meals';
export { deleteTrip, editTrip, listenTrips, startTrip, type StartTrip, type TripEdit } from './trips';
