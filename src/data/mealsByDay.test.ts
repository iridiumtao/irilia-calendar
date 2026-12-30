import { mealsByDay } from './mealsByDay';

type TestMeal = { id: string; date: string; ownerUid: string; name: string };
const meal = (date: string, ownerUid: string, name = ''): TestMeal => ({
  id: `${date}_${ownerUid}`,
  date,
  ownerUid,
  name,
});

describe('mealsByDay', () => {
  it("groups each day's meals by whose meal it is, whoever planned it", () => {
    const mine = meal('2027-01-12', 'me', 'Soup');
    const forPartner = meal('2027-01-12', 'partner', 'Ramen');
    const later = meal('2027-01-13', 'partner');

    expect(mealsByDay([mine, forPartner, later], ['me', 'partner'])).toEqual({
      '2027-01-12': { me: mine, partner: forPartner },
      '2027-01-13': { partner: later },
    });
  });

  it('leaves out meals of people who are no longer members, so their seat is not shown', () => {
    const removed = meal('2027-01-12', 'left');
    const mine = meal('2027-01-12', 'me');

    expect(mealsByDay([removed, mine], ['me', 'partner'])).toEqual({ '2027-01-12': { me: mine } });
    expect(mealsByDay([removed], ['me'])).toEqual({});
  });

  it('a day nobody has planned is simply missing', () => {
    const byDay = mealsByDay([meal('2027-01-12', 'me')], ['me', 'partner']);

    expect(byDay['2027-01-14']).toBeUndefined();
    expect(byDay['2027-01-12'].partner).toBeUndefined();
  });

  it('skips a malformed meal without a date or an owner instead of failing', () => {
    const broken = [
      { id: 'x', name: '' },
      { id: 'y', date: 7, ownerUid: 'me' },
      { id: 'z', date: '2027-01-12' },
      { id: 'p', date: '__proto__', ownerUid: 'me' },
    ] as unknown as TestMeal[];

    expect(mealsByDay(broken, ['me'])).toEqual({});
    expect(({} as Record<string, unknown>).me).toBeUndefined();
  });
});
