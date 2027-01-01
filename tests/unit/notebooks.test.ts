import { expect, test } from "vitest";
import { pickUp, subjectToOpen, tally } from "@/lib/notebooks";
import type { DatedMark, LibraryDoc, Subject } from "@/lib/types";

const today = "2027-01-02";
const pdf = (over: Partial<LibraryDoc> = {}): LibraryDoc => ({
  id: "a",
  subjectId: "one",
  title: "Made-up lecture",
  isPdf: true,
  pageCount: 10,
  fileSize: 100,
  ready: true,
  lastPage: 1,
  createdAt: "2027-01-01T08:00:00.000Z",
  readAt: null,
  marks: [],
  toExplain: 0,
  noteCount: 0,
  lastNote: null,
  ...over,
});
const got = (page: number, on: string | null = null): DatedMark => ({ page, state: "got_it", on });

test("counts a page to look at again as left", () => {
  expect(tally([pdf({ marks: [got(1), { page: 2, state: "look_again", on: today }] })], today)).toEqual({ total: 10, left: 9, doneToday: 0, lookAgain: 1 });
});

test("counts as done today only what was got today", () => {
  expect(tally([pdf({ marks: [got(1, today), got(2, "2027-01-01"), got(3)] }), pdf({ id: "b", marks: [got(1, today)] })], today)).toMatchObject({ total: 20, left: 16, doneToday: 2 });
});

test("leaves out class notes and unfinished uploads", () => {
  expect(tally([pdf({ isPdf: false, pageCount: null }), pdf({ ready: false })], today)).toEqual({ total: 0, left: 0, doneToday: 0, lookAgain: 0 });
});

test("picks up what was read last, or else the newest", () => {
  const old = pdf({ id: "old", createdAt: "2026-12-01T08:00:00.000Z" });
  const fresh = pdf({ id: "fresh" });
  expect(pickUp([old, fresh])?.id).toBe("fresh");
  expect(pickUp([{ ...old, readAt: "2026-12-02T08:00:00.000Z" }, fresh])?.id).toBe("old");
  expect(pickUp([{ ...fresh, ready: false }, old])?.id).toBe("old");
  expect(pickUp([])).toBeUndefined();
});

test("opens on the subject read last, or else the first", () => {
  const subjects = ["one", "two"].map((id): Subject => ({ id, name: id, color: { hue: 1, strength: 1 }, icon: "book-open", examOn: null }));
  expect(subjectToOpen(subjects, [pdf()])).toBe("one");
  expect(subjectToOpen(subjects, [pdf({ readAt: "2027-01-01T08:00:00.000Z" }), pdf({ subjectId: "two", readAt: "2027-01-02T08:00:00.000Z" })])).toBe("two");
  expect(subjectToOpen([], [])).toBeUndefined();
});
