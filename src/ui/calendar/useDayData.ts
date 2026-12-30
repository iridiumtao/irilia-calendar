import { useCallback, useMemo } from 'react';

import { mealId } from '../../data';
import type { Meal, Trip } from '../../model/mealPlan';
import type { People } from '../people';
import type { DayData } from './MonthGrid';

type Doc<T> = T & { id: string };

// What is on one day for you and your partner: used by the month grid and the day pop-up.
export function useDayData(meals: Doc<Meal>[], trips: Doc<Trip>[], { me, partner }: People) {
  const mealsById = useMemo(() => new Map(meals.map((m) => [m.id, m])), [meals]);
  const tripsByDate = useMemo(() => {
    const byDate = new Map<string, Doc<Trip>[]>();
    for (const trip of trips) {
      if (!trip.date) continue;
      byDate.set(trip.date, [...(byDate.get(trip.date) ?? []), trip]);
    }
    return byDate;
  }, [trips]);

  return useCallback(
    (key: string): DayData => {
      const onDay = tripsByDate.get(key) ?? [];
      return {
        mine: mealsById.get(mealId(key, me.uid)),
        theirs: partner ? mealsById.get(mealId(key, partner.uid)) : undefined,
        myTrips: onDay.filter((trip) => trip.ownerUid === me.uid),
        theirTrips: partner ? onDay.filter((trip) => trip.ownerUid === partner.uid) : [],
      };
    },
    [mealsById, tripsByDate, me.uid, partner],
  );
}
