import { expect, test } from "vitest";
import { contents, latestFirst, pickUp, progress, subjectToOpen, tally } from "@/lib/notebooks";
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

const again = (page: number): DatedMark => ({ page, state: "look_again", on: today });
const read = "2027-01-01T09:00:00.000Z";
test.each<[string, Partial<LibraryDoc>, { state: string; left: string }]>([
  ["nobody opened", {}, { state: "Not started", left: "10 pages left" }],
  ["being read", { lastPage: 4, readAt: read, marks: [got(1)] }, { state: "On page 4", left: "9 pages left" }],
  ["with pages to look at again", { lastPage: 4, readAt: read, marks: [got(1), again(2), again(3)], toExplain: 2 }, { state: "2 to look at again, 2 to explain", left: "9 pages left" }],
  ["with one page left", { pageCount: 2, readAt: read, lastPage: 2, marks: [got(1)] }, { state: "On page 2", left: "1 page left" }],
  ["read to the end", { pageCount: 1, readAt: read, marks: [got(1)] }, { state: "1 page", left: "All read" }],
])("says how far a PDF %s has got", (_, over, words) => {
  expect(progress(pdf(over))).toEqual(words);
});

test("says how far a class note has got", () => {
  const note = (noteCount: number, toExplain: number) => progress(pdf({ isPdf: false, pageCount: null, noteCount, toExplain }));
  expect(note(0, 0)).toEqual({ state: "No keywords yet", left: "" });
  expect(note(1, 1)).toEqual({ state: "1 keyword", left: "1 to explain" });
  expect(note(5, 0)).toEqual({ state: "5 keywords", left: "All explained" });
});

test("counts what a subject holds", () => {
  const note = pdf({ isPdf: false });
  expect(contents([pdf(), pdf(), note])).toBe("2 PDFs, 1 class note");
  expect(contents([note, note])).toBe("2 class notes");
  expect(contents([])).toBe("");
});

test("puts what was read or added last first, and keeps the rest in order", () => {
  const day = (n: number) => `2027-01-0${n}T08:00:00.000Z`;
  const docs = [pdf({ id: "old", createdAt: day(1) }), pdf({ id: "same", createdAt: day(1) }), pdf({ id: "added", createdAt: day(3) }), pdf({ id: "read", createdAt: day(1), readAt: day(4) })];
  expect(latestFirst(docs).map((doc) => doc.id)).toEqual(["read", "added", "old", "same"]);
});
