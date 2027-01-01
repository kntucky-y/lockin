import { dayNumber } from "@/lib/streak";

export type StudyPlan =
  | { kind: "no-pages" }
  | { kind: "done" }
  | { kind: "no-date" | "today" | "past"; left: number }
  | { kind: "ahead"; left: number; days: number; goal: number; doneToday: number };

type Input = { examOn: string | null; today: string; /** Pages in the subject. */ total: number; /** Those not marked Got it. */ left: number; doneToday: number };

/** What is left to read, shared out over the days before the exam. */
export function studyPlan({ examOn, today, total, left, doneToday }: Input): StudyPlan {
  if (total === 0) return { kind: "no-pages" };
  if (left === 0) return { kind: "done" };
  if (!examOn) return { kind: "no-date", left };
  // Today counts and the day of the exam doesn't.
  const days = dayNumber(examOn) - dayNumber(today);
  if (days <= 0) return { kind: days === 0 ? "today" : "past", left };
  // From what was left this morning, or the goal would shrink with every page finished.
  return { kind: "ahead", left, days, goal: Math.ceil((left + doneToday) / days), doneToday };
}
