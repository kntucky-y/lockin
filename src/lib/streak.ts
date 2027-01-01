// Whole days since 1970. A date on its own is read as UTC, so daylight saving can't stretch one.
export const dayNumber = (day: string) => Date.parse(day) / 86_400_000;

export function streak(days: string[], today: string): { current: number; longest: number } {
  const now = dayNumber(today);
  let [current, longest, run, last] = [0, 0, 0, NaN];
  for (const day of days.map(dayNumber).sort((a, b) => a - b)) {
    if (day === last) continue;
    run = day === last + 1 ? run + 1 : 1;
    last = day;
    longest = Math.max(longest, run);
    // Yesterday still counts, until a whole day is missed. A day past today came from a zone ahead.
    if (day === now || day === now - 1) current = run;
  }
  return { current, longest };
}

// The first character as a person sees it, so an accented letter or an emoji stays whole.
export function initial(name: string): string {
  // Spaces and direction marks draw nothing.
  const visible = name.trim().replace(/^[\s\p{Default_Ignorable_Code_Point}]+/u, "");
  const segmenter = new Intl.Segmenter();
  const [first] = segmenter.segment(visible);
  if (!first) return "";
  const capital = first.segment.toUpperCase();
  // "ß" and the ligatures grow into several letters in capitals.
  return [...segmenter.segment(capital)].length === 1 ? capital : first.segment;
}
