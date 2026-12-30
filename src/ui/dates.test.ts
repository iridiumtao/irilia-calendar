import { dateKey, monthCells, monthOf, parseKey } from './dates';

describe('dates', () => {
  it('round-trips local date keys', () => {
    expect(dateKey(parseKey('2027-01-05'))).toBe('2027-01-05');
    expect(monthOf('2027-01-05')).toBe(2027 * 12);
  });

  it('starts weeks on Monday and uses 5 rows when the month fits', () => {
    // January 2027 starts on a Friday.
    const cells = monthCells(monthOf('2027-01-01'));
    expect(cells).toHaveLength(35);
    expect(cells[0]).toEqual({ key: '2026-12-28', day: 28, inMonth: false });
    expect(cells[4]).toEqual({ key: '2027-01-01', day: 1, inMonth: true });
  });

  it('uses 6 rows when the month needs them', () => {
    // August 2027 starts on a Sunday and has 31 days.
    const cells = monthCells(monthOf('2027-08-01'));
    expect(cells).toHaveLength(42);
    expect(cells[6].key).toBe('2027-08-01');
  });
});
