import { expect, it } from "vitest";
import { sheetPages } from "@/lib/sheet";
import type { Note } from "@/lib/types";

const note = (id: string, page: number | null) => ({ id, page }) as Note;
const shape = (notes: Note[], summaries: { page: number; body: string }[] = []) =>
  sheetPages({ notes, summaries }).map(({ page, summary, notes }) => [page, summary, ...notes.map((each) => each.id)]);

it("puts pages in order, and leaves out those with nothing on them", () => {
  expect(shape([note("b", 9), note("c", 9), note("a", 2)])).toEqual([[2, null, "a"], [9, null, "b", "c"]]);
  expect(shape([])).toEqual([]);
});

it("shows a page that has only a summary", () => {
  expect(shape([note("a", 2)], [{ page: 1, body: "Queues" }, { page: 2, body: "States" }, { page: 10, body: "End" }])).toEqual([[1, "Queues"], [2, "States", "a"], [10, "End"]]);
});

it("keeps class keywords off every page", () => {
  expect(shape([note("a", 2), note("keyword", null)])).toEqual([[2, null, "a"]]);
});
