// Date helpers. Weeks run Monday to Sunday, as in the original site.

/** The original site fixes "today" to Monday, December 7, 2026. Real dates arrive with accounts. */
export const TODAY = new Date(2026, 11, 7);

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DOW_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function mondayOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const shift = (x.getDay() + 6) % 7; // days since Monday
  x.setDate(x.getDate() - shift);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

/** "2026-12-07" style date, used as the calendar key. */
export function isoOf(d: Date): string {
  const p = (n: number) => (n < 10 ? "0" : "") + n;
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The grocery list opens on the current week, and from Saturday it rolls forward to next week. */
export function defaultWeekStart(): Date {
  let m = mondayOf(TODAY);
  if (TODAY.getDay() === 6) m = addDays(m, 7);
  return m;
}

/** Nine weeks to choose from: three before this one, this one, and five after. */
export const WEEK_OPTIONS: Date[] = Array.from({ length: 9 }, (_, i) => addDays(addDays(mondayOf(TODAY), -21), i * 7));

export function fmtDayLabel(d: Date): string {
  return DOW_NAMES[d.getDay()] + ", " + MONTH_NAMES[d.getMonth()] + " " + d.getDate();
}

export function fmtShort(d: Date): string {
  return MONTH_NAMES[d.getMonth()].slice(0, 3) + " " + d.getDate();
}

export function weekLabel(start: Date): string {
  return "Mon " + fmtShort(start) + " – Sun " + fmtShort(addDays(start, 6)) + ", " + start.getFullYear();
}
