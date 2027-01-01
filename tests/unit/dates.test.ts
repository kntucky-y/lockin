import { afterEach, describe, expect, it, vi } from "vitest";
import { classNoteTitle, countdown, examDay, localToday } from "@/lib/dates";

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

it("writes the day of an exam, whatever the time zone", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(examDay("2027-01-14")).toEqual({ long: "Thursday 14 January", short: "14 January", month: "Jan", day: "14" });
  expect(examDay("2027-09-05")).toMatchObject({ long: "Sunday 5 September", month: "Sep", day: "5" });
});

it("counts whole days across a daylight saving change", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(countdown("2027-03-15", "2027-03-13")).toBe("2 days");
  expect(countdown("2027-11-08", "2027-11-06")).toBe("2 days");
});

it("titles a class note with the local day", () => {
  vi.stubEnv("TZ", "Asia/Manila");
  expect(classNoteTitle(new Date("2026-12-31T20:00:00Z"))).toBe("Class notes, 1 January");
});
