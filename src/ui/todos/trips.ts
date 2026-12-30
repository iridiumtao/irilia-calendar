import type { Trip } from '../../model/mealPlan';
import { shortDate } from '../dates';
import { t } from '../i18n';

export type Doc<T> = T & { id: string };

export const tripTitle = (trip: Pick<Trip, 'name'>) => trip.name.trim() || t('newTripName');

export const tripWhen = (trip: Pick<Trip, 'date'>) => (trip.date ? shortDate(trip.date) : t('noDateYet'));

// "3 left: milk, eggs, bread", from the to-dos not done yet, in the order they were added; an empty
// list says nothing.
export function tripLeft(trip: Pick<Trip, 'items'>): string {
  const items = Object.values(trip.items).sort(
    (a, b) => (a.addedAt?.toMillis?.() ?? 0) - (b.addedAt?.toMillis?.() ?? 0),
  );
  if (items.length === 0) return '';
  const toBuy = items.filter((item) => !item.done);
  if (toBuy.length === 0) return t('allBought');
  return t('toBuy', { count: String(toBuy.length), items: toBuy.map((item) => item.text).join(', ') });
}

// A list with a date whose to-dos are all done is over: it leaves the To-Dos tab, and stays on its day.
const finished = (trip: Trip) => {
  const items = Object.values(trip.items);
  return !!trip.date && items.length > 0 && items.every((item) => item.done);
};

// The trips still to shop for, soonest first, then the ones with no date yet.
export function tripsToShop<T extends Trip>(trips: T[], ownerUid: string): T[] {
  const open = trips.filter((trip) => trip.ownerUid === ownerUid && !finished(trip));
  const dated = open.filter((trip) => trip.date).sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : 0));
  return [...dated, ...open.filter((trip) => !trip.date)];
}
