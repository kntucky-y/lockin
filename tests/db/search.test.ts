import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { searchNotes } from "@/actions/search";
import { asOwner } from "@/lib/db";
import { newOwner, removeAll, seed } from "./seed";

const requireViewer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/viewer", () => ({ requireViewer }));

let a: string;
let b: string;
let mine: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  a = newOwner();
  b = newOwner();
  mine = await seed(a);
  await seed(b);
  requireViewer.mockReset().mockResolvedValue({ id: a });
});
afterEach(() => removeAll(a, b));

const add = async (term: string, meaning = "", minutes = 0) => {
  const id = randomUUID();
  await asOwner(a, (sql) => [
    sql`insert into notes (id, owner, document_id, term, meaning, color, created_at)
      values (${id}, ${a}, ${mine.document}, ${term}, ${meaning}, 'yellow', now() + ${minutes} * interval '1 minute')`,
  ]);
  return id;
};
const found = async (query: string) => (await searchNotes(query)).map((hit) => hit.term);

test("finds words and meanings in any letter case, newest first, and only the person's own", async () => {
  const id = await add("Starvation", "A job never gets a turn.", 1);
  await add("Aging", "Ends STARVATION.", 2);
  expect(await searchNotes("  starVation ")).toEqual([
    expect.objectContaining({ term: "Aging" }),
    { noteId: id, page: null, documentId: mine.document, documentTitle: "Made-up lecture", term: "Starvation", meaning: "A job never gets a turn." },
  ]);
  // Both people have this one.
  expect(await searchNotes("made-up term")).toEqual([expect.objectContaining({ noteId: mine.note })]);
});

test("finds a page's summary, and only the person's own", async () => {
  // Both people have this one.
  expect(await searchNotes("MADE-UP summary")).toEqual([
    { noteId: null, page: 1, documentId: mine.document, documentTitle: "Made-up lecture", term: "Page 1", meaning: "made-up summary" },
  ]);
  // Notes come first, newest first. A summary has no date of its own.
  expect(await found("made-up")).toEqual(["made-up term", "Page 1"]);
});

test("takes %, _ and \\ as themselves", async () => {
  await add("50% load", "", 1);
  await add("page_table", "", 2);
  await add("C:\\temp", "", 3);
  expect(await found("%")).toEqual(["50% load"]);
  expect(await found("_")).toEqual(["page_table"]);
  expect(await found("\\")).toEqual(["C:\\temp"]);
  expect(await found("0%l")).toEqual([]);
});

test("gives nothing for nothing, or for what couldn't be a search", async () => {
  for (const query of ["", "   ", "x".repeat(201), "a\u0000b", 7 as unknown as string]) expect(await searchNotes(query)).toEqual([]);
});

test("stops at 50", async () => {
  await asOwner(a, (sql) => [
    sql`insert into notes (id, owner, document_id, term, color) select gen_random_uuid(), ${a}, ${mine.document}, 'many ' || n, 'blue' from generate_series(1, 60) n`,
  ]);
  expect(await searchNotes("many")).toHaveLength(50);
});
