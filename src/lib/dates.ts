import { dayNumber } from "@/lib/streak";

export function localToday(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** What fits on a notebook's cover. */
export function countdown(examOn: string | null, today: string): string {
  if (!examOn) return "No exam";
  const days = dayNumber(examOn) - dayNumber(today);
  if (days < 0) return "Exam over";
  return days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`;
}

const part = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(Date.parse(day));

/** The day of an exam in words, and for a leaf of a calendar. */
export const examDay = (examOn: string) => ({
  // A date on its own is midnight in UTC, so it is read there too.
  long: part(examOn, { weekday: "long", day: "numeric", month: "long" }),
  short: part(examOn, { day: "numeric", month: "long" }),
  // Three letters for each, where the short form of September has four.
  month: part(examOn, { month: "long" }).slice(0, 3),
  day: part(examOn, { day: "numeric" }),
});

export const classNoteTitle = (now: Date = new Date()): string =>
  `Class notes, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(now)}`;

// In the reader's own time zone, so only right in the browser.
export const longDate = (instant: string): string =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(Date.parse(instant));
