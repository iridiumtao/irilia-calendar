import { getLanguage } from './i18n';

// Dates in the data are local 'YYYY-MM-DD' strings with no time or time zone (ADR-0004).

const pad = (n: number) => String(n).padStart(2, '0');

export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayKey = () => dateKey(new Date());

// The day `n` days after `key` (before, when negative).
export function addDays(key: string, n: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

// "Tuesday" / "星期二"
export const weekdayName = (key: string) => parseKey(key).toLocaleDateString(locale(), { weekday: 'long' });

// A month as a single number, so moving months is +1 / -1.
export type MonthIndex = number;
export const monthOf = (key: string): MonthIndex => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
export const yearOfMonth = (m: MonthIndex) => Math.floor(m / 12);

export type Cell = { key: string; day: number; inMonth: boolean };

// Weeks start on Monday, as in the design; 5 rows when the month fits, otherwise 6.
export function monthCells(month: MonthIndex): Cell[] {
  const year = yearOfMonth(month);
  const mo = month % 12;
  const lead = (new Date(year, mo, 1).getDay() + 6) % 7;
  const days = new Date(year, mo + 1, 0).getDate();
  const total = lead + days > 35 ? 42 : 35;
  return Array.from({ length: total }, (_, n) => {
    const d = new Date(year, mo, 1 - lead + n);
    return { key: dateKey(d), day: d.getDate(), inMonth: d.getMonth() === mo };
  });
}

const locale = () => (getLanguage() === 'zh-Hant' ? 'zh-Hant-TW' : 'en-US');

export const monthName = (m: MonthIndex) =>
  new Date(yearOfMonth(m), m % 12, 1).toLocaleDateString(locale(), { month: 'long' });

// Monday first; 2024-01-01 was a Monday.
export const weekdayNames = () =>
  Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' }));

// "Tue, Jan 5" / "1月5日 週二"
export const shortDate = (key: string) =>
  parseKey(key).toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' });

// "Tuesday, January 5" / "1月5日 星期二", for screen readers.
export const longDate = (key: string) =>
  parseKey(key).toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' });
