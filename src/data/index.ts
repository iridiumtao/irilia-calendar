// Data layer for calendars, meals and shopping trips (ADR-0003, ADR-0004). No UI here.
//
// Writes return a promise that settles when the server accepts or rejects them. Offline it stays
// pending until reconnection, so do not await it in UI code; .catch() it to show
// "this change was not saved" (ADR-0003).
export type { CalendarContext, ListKind } from './context';
export { addItem, removeItem, setItemDone, type ListRef } from './items';
export type { Listing } from './lists';
export { deleteMeal, editMeal, listenMeals, mealId, planMeal, type MealEdit, type PlanMeal } from './meals';
export { deleteTrip, editTrip, listenTrips, startTrip, type StartTrip, type TripEdit } from './trips';
export { createMyCalendar, findMyCalendarsOnServer, firestoreCalendarDeps, listenMyCalendars } from './calendars';
