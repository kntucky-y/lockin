import { afterEach, describe, expect, it, vi } from "vitest";
import { classNoteTitle, countdown, examLabel, localToday } from "@/lib/dates";

afterEach(() => vi.unstubAllEnvs());

describe("localToday", () => {
  it("gives the date in the local time zone, not UTC", () => {
    const now = new Date("2027-01-17T20:00:00Z");
    vi.stubEnv("TZ", "Asia/Manila");
    expect(localToday(now)).toBe("2027-01-18");
    vi.stubEnv("TZ", "America/New_York");
    expect(localToday(now)).toBe("2027-01-17");
  });

  it("pads month and day", () => {
    expect(localToday(new Date(2027, 2, 5))).toBe("2027-03-05");
  });
});

it.each([
  [null, "No exam"],
  ["2027-03-16", "3 days"],
  ["2027-03-14", "Tomorrow"],
  ["2027-03-13", "Today"],
  ["2027-03-12", "Exam over"],
])("a cover with an exam on %s says %s", (examOn, words) => {
  expect(countdown(examOn, "2027-03-13")).toBe(words);
});

describe("examLabel", () => {
  const today = "2027-01-01";

  it.each([
    ["2027-01-18", "Exam in 17 days, 18 January"],
    ["2027-01-02", "Exam tomorrow, 2 January"],
    ["2027-01-01", "Exam today"],
    ["2026-12-20", "Exam was 20 December"],
    [null, "No exam date yet"],
  ])("labels %s", (examOn, label) => {
    expect(examLabel(examOn, today)).toBe(label);
  });

  it("counts whole days across a daylight saving change", () => {
    vi.stubEnv("TZ", "America/New_York");
    expect(examLabel("2027-03-15", "2027-03-13")).toBe("Exam in 2 days, 15 March");
    expect(examLabel("2027-11-08", "2027-11-06")).toBe("Exam in 2 days, 8 November");
  });
});

it("titles a class note with the local day", () => {
  vi.stubEnv("TZ", "Asia/Manila");
  expect(classNoteTitle(new Date("2026-12-31T20:00:00Z"))).toBe("Class notes, 1 January");
});
