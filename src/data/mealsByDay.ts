// The month grid and the day popup show one seat per current member, each with that member's meal
// for the day, whoever planned it (ADR-0004). Meals of removed members stay in the database but get
// no seat. No Firebase here, so it is tested on its own.

type MealLike = { date: string; ownerUid: string };

// date ('YYYY-MM-DD') -> member uid -> that member's meal. A day or a member with nothing planned is
// missing. memberUids comes from the calendar document; its order does not matter here.
export type MealsByDay<M> = Record<string, Record<string, M>>;

// 'YYYY-MM-DD'. Also keeps a date such as '__proto__' from writing onto Object.prototype.
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function mealsByDay<M extends MealLike>(meals: readonly M[], memberUids: readonly string[]): MealsByDay<M> {
  const members = new Set(memberUids);
  const byDay: MealsByDay<M> = {};
  for (const meal of meals) {
    // Skips a malformed document rather than failing the whole calendar.
    if (typeof meal.date !== 'string' || !DAY.test(meal.date) || !members.has(meal.ownerUid)) continue;
    (byDay[meal.date] ??= {})[meal.ownerUid] = meal;
  }
  return byDay;
}
