// Date helpers. Weeks run Monday to Sunday. "Today" is the visitor's own date.

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DOW_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Today's date on this device, at midnight. */
export function todayDate(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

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

/** "2026-12-07" style date, used as the planner key. */
export function isoOf(d: Date): string {
  const p = (n: number) => (n < 10 ? "0" : "") + n;
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The grocery list opens on the current week, and from Saturday it rolls forward to next week. */
export function defaultWeekStart(today: Date): Date {
  let m = mondayOf(today);
  if (today.getDay() === 6) m = addDays(m, 7);
  return m;
}

/** Nine weeks to choose from: three before this one, this one, and five after. */
export function weekOptions(today: Date): Date[] {
  return Array.from({ length: 9 }, (_, i) => addDays(addDays(mondayOf(today), -21), i * 7));
}

export function fmtDayLabel(d: Date): string {
  return DOW_NAMES[d.getDay()] + ", " + MONTH_NAMES[d.getMonth()] + " " + d.getDate();
}

export function fmtShort(d: Date): string {
  return MONTH_NAMES[d.getMonth()].slice(0, 3) + " " + d.getDate();
}

/** "Mon Dec 7 – Sun Dec 13, 2026"; the year comes from the Sunday, so a week across New Year reads right. */
export function weekLabel(start: Date): string {
  const end = addDays(start, 6);
  return "Mon " + fmtShort(start) + " – Sun " + fmtShort(end) + ", " + end.getFullYear();
}
