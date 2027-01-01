export function localToday(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function examLabel(examOn: string | null, today: string): string {
  if (!examOn) return "No exam date yet";
  // A date-only string parses as UTC midnight, so daylight saving can't shorten a day.
  const days = (Date.parse(examOn) - Date.parse(today)) / 86_400_000;
  if (days === 0) return "Exam today";
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(Date.parse(examOn));
  if (days < 0) return `Exam was ${date}`;
  return days === 1 ? `Exam tomorrow, ${date}` : `Exam in ${days} days, ${date}`;
}

export const classNoteTitle = (now: Date = new Date()): string =>
  `Class notes, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(now)}`;

// In the reader's own time zone, so only right in the browser.
export const longDate = (instant: string): string =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(Date.parse(instant));
