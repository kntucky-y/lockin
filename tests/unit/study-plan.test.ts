import { expect, test } from "vitest";
import { studyPlan } from "@/lib/study-plan";

const plan = (over = {}) => studyPlan({ examOn: "2027-01-14", today: "2027-01-02", total: 48, left: 29, doneToday: 0, ...over });

test("splits what is left over the days before the exam", () => {
  expect(plan()).toEqual({ kind: "ahead", left: 29, days: 12, goal: 3, doneToday: 0 });
  expect(plan({ examOn: "2027-01-03" })).toMatchObject({ days: 1, goal: 29 });
});

test("the goal holds still while pages are finished during the day", () => {
  expect(plan({ left: 28, doneToday: 1 })).toMatchObject({ goal: 3, doneToday: 1 });
  expect(plan({ left: 24, doneToday: 5 })).toMatchObject({ goal: 3, doneToday: 5 });
});

test("has no goal on the day of the exam, after it, or without one", () => {
  expect(plan({ examOn: "2027-01-02" })).toEqual({ kind: "today", left: 29 });
  expect(plan({ examOn: "2027-01-01" })).toEqual({ kind: "past", left: 29 });
  expect(plan({ examOn: null })).toEqual({ kind: "no-date", left: 29 });
});

test("is done only when there were pages to read", () => {
  expect(plan({ left: 0 })).toEqual({ kind: "done" });
  expect(plan({ left: 0, examOn: null })).toEqual({ kind: "done" });
  expect(plan({ total: 0, left: 0 })).toEqual({ kind: "no-pages" });
});
