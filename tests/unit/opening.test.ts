import { beforeEach, expect, test, vi } from "vitest";
import type { LibraryDoc } from "@/lib/types";

const doc: LibraryDoc = {
  id: "a", subjectId: "s", title: "Made-up lecture", isPdf: true, pageCount: 9, fileSize: 1, ready: true, lastPage: 1, createdAt: "2027-01-01T00:00:00.000Z", readAt: null, toExplain: 0, noteCount: 0, lastNote: null,
  marks: [{ page: 1, state: "got_it", on: "2026-12-30" }, { page: 2, state: "got_it", on: null }],
};
const other = { ...doc, id: "b" };
let opening: typeof import("@/lib/opening");

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date(2027, 0, 2, 9) });
  opening = await import("@/lib/opening");
  return () => vi.useRealTimers();
});

const show = () => opening.withCarried([doc, other], opening.carriedNow());

test("shows the page and marks this tab made over older data",  () => {
  opening.carryMark("a", 1, "got_it");
  opening.carryMark("a", 2, null);
  opening.carryMark("a", 5, "got_it");
  opening.carryMark("a", 3, "look_again");
  opening.carryPage("a", 6);
  const [shown, untouched] = show();
  expect(shown).toMatchObject({ lastPage: 6, readAt: new Date().toISOString() });
  expect(shown!.marks).toEqual([
    // Already so, and it stays a page of its first day.
    { page: 1, state: "got_it", on: "2026-12-30" },
    { page: 3, state: "look_again", on: "2027-01-02" },
    { page: 5, state: "got_it", on: "2027-01-02" },
  ]);
  expect(untouched).toBe(other);
  opening.putDown();
  expect(show()[0]).toBe(doc);
});

test("waits for every save, even one that fails", async () => {
  let fail: (error: Error) => void = () => {};
  opening.carryUntil(Promise.resolve());
  opening.carryUntil(new Promise((_, reject) => (fail = reject)));
  let done = false;
  void opening.settled().then(() => (done = true));
  await vi.advanceTimersByTimeAsync(50);
  expect(done).toBe(false);
  fail(new Error("offline"));
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toBe(true);
});
