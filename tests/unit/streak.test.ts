import { expect, test } from "vitest";
import { initial, streak } from "@/lib/streak";

const today = "2027-01-10";

test.each([
  ["no days", [], 0, 0],
  ["only today", ["2027-01-10"], 1, 1],
  ["a run ending yesterday, which is still alive", ["2027-01-07", "2027-01-08", "2027-01-09"], 3, 3],
  ["a run ending two days ago", ["2027-01-06", "2027-01-07", "2027-01-08"], 0, 3],
  ["days in any order", ["2027-01-10", "2027-01-02", "2027-01-09", "2027-01-01", "2027-01-03"], 2, 3],
  ["a day after today, from a browser a zone ahead", ["2027-01-09", "2027-01-10", "2027-01-11"], 2, 3],
  ["only a day after today", ["2027-01-11"], 0, 1],
  ["a repeated day", ["2027-01-08", "2027-01-09", "2027-01-10", "2027-01-10"], 3, 3],
] as const)("%s", (_, days, current, longest) => {
  expect(streak([...days], today)).toEqual({ current, longest });
});

test.each([
  ["a month end", ["2027-04-29", "2027-04-30", "2027-05-01"]],
  ["a leap day", ["2028-02-28", "2028-02-29", "2028-03-01"]],
  ["a spring daylight saving change", ["2027-03-27", "2027-03-28", "2027-03-29"]],
  ["an autumn daylight saving change", ["2027-10-30", "2027-10-31", "2027-11-01"]],
])("a run over %s stays whole", (_, days) => {
  const zone = process.env.TZ;
  process.env.TZ = "Europe/London";
  try {
    expect(streak(days, days[2]!)).toEqual({ current: 3, longest: 3 });
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

// An accented letter or an emoji can be several code points, and a person sees one.
test.each([
  ["  kent ", "K"],
  ["e\u0301lise", "E\u0301"],
  ["👩‍🔬 Ada", "👩‍🔬"],
  ["   ", ""],
  // These grow into two or three letters in capitals.
  ["ßen", "ß"],
  ["ﬃ", "ﬃ"],
  // A direction mark draws nothing, so it can't be the initial.
  ["\u200fAda", "A"],
  ["\u200e \u2067", ""],
])("the initial of %j is %j", (name, letter) => {
  expect(initial(name)).toBe(letter);
});
