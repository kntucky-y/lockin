import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "@/app/api/changes/route";
import { applyChange } from "@/lib/changes";
import { localToday } from "@/lib/dates";
import { asOwner } from "@/lib/db";
import { getStudy } from "@/lib/queries";
import type { Change, NoteInput } from "@/lib/schemas";
import { newOwner, removeAll, seed } from "./seed";

const getViewer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/viewer", () => ({ getViewer }));
// Passes through, so one test can make one transaction fail.
vi.mock("@/lib/db", async (original) => {
  const actual = await original<typeof import("@/lib/db")>();
  return { ...actual, asOwner: vi.fn(actual.asOwner) };
});

let a: string;
let b: string;
let mine: Awaited<ReturnType<typeof seed>>;
let theirs: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  a = newOwner();
  b = newOwner();
  mine = await seed(a);
  theirs = await seed(b);
  getViewer.mockReset().mockResolvedValue({ id: a });
});
afterEach(() => removeAll(a, b));

const note = (over: Partial<NoteInput> = {}): NoteInput => ({
  id: randomUUID(),
  documentId: mine.document,
  term: "made-up word",
  meaning: "",
  color: "blue",
  page: null,
  rects: null,
  createdAt: "2027-01-01T08:00:00.000Z",
  boxed: false,
  ...over,
});
const save = (value: NoteInput, restore?: { step: number; dueOn: string | null }): Change => ({ type: "saveNote", note: value, restore });
const mark = (page: number, state: "got_it" | "look_again" | null, documentId = mine.document): Change => ({ type: "markPage", documentId, page, state });

async function stored(owner: string) {
  const [notes, marks] = await asOwner(owner, (sql) => [
    sql`select id, document_id, term, meaning, color, page, rects, step, due_on::text, created_at, updated_at from notes order by id`,
    sql`select document_id, page, state from page_marks order by document_id, page`,
  ]);
  return { notes: notes as Record<string, unknown>[], marks };
}
const row = async (id: string) => (await stored(a)).notes.find((item) => item.id === id);

async function secondDocument(pageCount: number | null = null) {
  const id = randomUUID();
  const file = pageCount === null ? null : `${a}/${id}.pdf`;
  await asOwner(a, (sql) => [
    sql`insert into documents (id, owner, subject_id, title, file_path, page_count, file_size)
      values (${id}, ${a}, ${mine.subject}, 'Second made-up lecture', ${file}, ${pageCount}, ${file && 1000})`,
  ]);
  return id;
}

describe("saveNote", () => {
  test("stores every field, once, and moves only updated_at on a later save", async () => {
    const first = note({ page: 2, rects: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.04 }] });
    expect(await applyChange(a, save(first), "2027-01-01")).toBe("ok");
    const before = await row(first.id);
    expect(before).toMatchObject({ document_id: mine.document, term: "made-up word", meaning: "", color: "blue", page: 2, rects: first.rects, step: 0, due_on: null });

    const next = { ...first, term: "other word", meaning: "explained", color: "pink" as const, page: 3, rects: [{ x: 0.5, y: 0.6, w: 0.1, h: 0.02 }] };
    expect(await applyChange(a, save({ ...next, createdAt: "2028-01-01T00:00:00.000Z" }), "2027-01-01")).toBe("ok");
    const after = await row(first.id);
    expect((await stored(a)).notes).toHaveLength(2);
    expect(after).toMatchObject({ document_id: mine.document, term: "other word", meaning: "explained", color: "pink", page: 3, rects: next.rects, due_on: "2027-01-01" });
    expect(after?.created_at).toEqual(before?.created_at);
    expect(after?.updated_at).not.toEqual(before?.updated_at);
  });

  test("a box stays one when it is changed, even by a version from before boxes", async () => {
    const box = note({ page: 2, rects: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }], boxed: true });
    expect(await applyChange(a, save(box), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, save({ ...box, term: "Process states", boxed: false }), "2027-01-01")).toBe("ok");
    expect((await getStudy(a, mine.document))?.notes.find((each) => each.id === box.id)).toMatchObject({ term: "Process states", boxed: true });
    // Undoing a delete brings it back as it was.
    await applyChange(a, { type: "deleteNote", id: box.id, documentId: mine.document }, "2027-01-01");
    await applyChange(a, save(box, { step: 0, dueOn: null }), "2027-01-01");
    expect((await getStudy(a, mine.document))?.notes.find((each) => each.id === box.id)).toMatchObject({ boxed: true });
  });

  test("another owner's note id, or one in another document, answers gone and changes nothing", async () => {
    const other = await secondDocument();
    const before = [await stored(a), await stored(b)];
    expect(await applyChange(a, save(note({ id: theirs.note })), "2027-01-01")).toBe("gone");
    expect(await applyChange(a, save(note({ id: mine.note, documentId: other })), "2027-01-01")).toBe("gone");
    expect([await stored(a), await stored(b)]).toEqual(before);
  });

  test("a document that is deleted or someone else's answers gone", async () => {
    const before = [await stored(a), await stored(b)];
    for (const documentId of [randomUUID(), theirs.document]) {
      expect(await applyChange(a, save(note({ documentId })), "2027-01-01")).toBe("gone");
    }
    expect([await stored(a), await stored(b)]).toEqual(before);
  });

  test("the due date follows the meaning, and restore puts it back", async () => {
    const value = note({ meaning: "   " });
    const at = async (over: Partial<NoteInput>, today: string, restore?: { step: number; dueOn: string | null }) => {
      expect(await applyChange(a, save({ ...value, ...over }, restore), today)).toBe("ok");
      return row(value.id);
    };
    expect(await at({}, "2027-01-01")).toMatchObject({ meaning: "", due_on: null });
    expect(await at({ meaning: "first" }, "2027-01-02")).toMatchObject({ due_on: "2027-01-02" });
    expect(await at({ meaning: "edited" }, "2027-01-03")).toMatchObject({ due_on: "2027-01-02" });
    expect(await at({ meaning: " \n " }, "2027-01-04")).toMatchObject({ meaning: "", due_on: null });
    expect(await at({ meaning: "again" }, "2027-01-05")).toMatchObject({ due_on: "2027-01-05", step: 0 });
    expect(await at({ meaning: "again" }, "2027-01-06", { step: 3, dueOn: "2027-02-01" })).toMatchObject({ step: 3, due_on: "2027-02-01" });
    expect(await at({ meaning: "later edit" }, "2027-01-07")).toMatchObject({ step: 3, due_on: "2027-02-01" });
  });

  test("restore also applies to a note that was deleted", async () => {
    const value = note({ meaning: "made-up" });
    expect(await applyChange(a, save(value, { step: 2, dueOn: "2027-03-01" }), "2027-01-01")).toBe("ok");
    expect(await row(value.id)).toMatchObject({ step: 2, due_on: "2027-03-01" });
  });

  // The outbox carries an unsent undo's restore onto later edits, so it can disagree with the meaning.
  test.each(["new", "existing"])("a meaning typed after an undo still gets a date, on a %s note", async (kind) => {
    const value = note();
    if (kind === "existing") await applyChange(a, save(value), "2027-01-01");
    await applyChange(a, save({ ...value, meaning: "typed" }, { step: 0, dueOn: null }), "2027-01-02");
    expect(await row(value.id)).toMatchObject({ meaning: "typed", step: 0, due_on: "2027-01-02" });
  });

  test.each(["new", "existing"])("a meaning cleared after an undo loses its date, on a %s note", async (kind) => {
    const value = note({ meaning: "explained" });
    if (kind === "existing") await applyChange(a, save(value), "2027-01-01");
    await applyChange(a, save({ ...value, meaning: "" }, { step: 3, dueOn: "2027-02-01" }), "2027-01-02");
    expect(await row(value.id)).toMatchObject({ meaning: "", step: 3, due_on: null });
  });

  test("a restore without a date keeps the row's date, and fills a missing one", async () => {
    const value = note({ meaning: "explained" });
    const restored = () => applyChange(a, save(value, { step: 2, dueOn: null }), "2027-01-05");
    await applyChange(a, save(value), "2027-01-01");
    await restored();
    expect(await row(value.id)).toMatchObject({ step: 2, due_on: "2027-01-01" });
    await asOwner(a, (sql) => [sql`update notes set due_on = null where id = ${value.id}`]);
    await restored();
    expect(await row(value.id)).toMatchObject({ due_on: "2027-01-05" });
  });

  test.each(["new", "blank"])("two first meanings saved at once on a %s note keep the first one's date", async (kind) => {
    for (let i = 0; i < 5; i++) {
      const value = note();
      if (kind === "blank") await applyChange(a, save(value), "2027-01-01");
      await Promise.all([
        applyChange(a, save({ ...value, meaning: "2027-01-01" }), "2027-01-01"),
        applyChange(a, save({ ...value, meaning: "2027-01-02" }), "2027-01-02"),
      ]);
      const saved = await row(value.id);
      // The meaning is the later write's, so the date has to be the other one's.
      expect(saved?.due_on).toBe(saved?.meaning === "2027-01-01" ? "2027-01-02" : "2027-01-01");
    }
  });

  test("keywords saved in reverse list in the order they were typed", async () => {
    await applyChange(a, save(note({ term: "second", createdAt: "2027-01-01T09:00:01.000Z" })), "2027-01-01");
    await applyChange(a, save(note({ term: "first", createdAt: "2027-01-01T09:00:00.000Z" })), "2027-01-01");
    const terms = (await getStudy(a, mine.document))?.notes.map((item) => item.term);
    expect(terms?.filter((term) => term !== "made-up term")).toEqual(["first", "second"]);
  });
});

describe("deleteNote", () => {
  const remove = (id: string, documentId = mine.document): Change => ({ type: "deleteNote", id, documentId });

  test("is ok twice", async () => {
    expect(await applyChange(a, remove(mine.note), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, remove(mine.note), "2027-01-01")).toBe("ok");
    expect((await stored(a)).notes).toEqual([]);
  });

  test("leaves another owner's note, and one in another document", async () => {
    const other = await secondDocument();
    const before = [await stored(a), await stored(b)];
    expect(await applyChange(a, remove(theirs.note), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, remove(theirs.note, theirs.document), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, remove(mine.note, other), "2027-01-01")).toBe("gone");
    expect([await stored(a), await stored(b)]).toEqual(before);
  });
});

describe("markPage", () => {
  test("sets, replaces and removes a mark", async () => {
    expect(await applyChange(a, mark(3, "got_it"), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, mark(3, "look_again"), "2027-01-01")).toBe("ok");
    expect((await stored(a)).marks).toContainEqual({ document_id: mine.document, page: 3, state: "look_again" });
    expect(await applyChange(a, mark(3, null), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, mark(3, null), "2027-01-01")).toBe("ok");
    expect((await stored(a)).marks).toHaveLength(1);
  });

  test("a mark keeps the day it became what it is", async () => {
    const day = async () => {
      const [rows] = await asOwner(a, (sql) => [sql`select marked_on::text as day from page_marks where document_id = ${mine.document} and page = 3`]);
      return (rows?.[0] as { day: string | null } | undefined)?.day;
    };
    await applyChange(a, mark(3, "look_again"), "2027-01-01");
    expect(await day()).toBe("2027-01-01");
    await applyChange(a, mark(3, "got_it"), "2027-01-02");
    expect(await day()).toBe("2027-01-02");
    // The same answer again, as after a dropped connection, isn't a page read today.
    await applyChange(a, mark(3, "got_it"), "2027-01-03");
    expect(await day()).toBe("2027-01-02");
    // One from before days were kept stays without one.
    await asOwner(a, (sql) => [sql`update page_marks set marked_on = null where page = 3`]);
    await applyChange(a, mark(3, "got_it"), "2027-01-03");
    expect(await day()).toBeNull();
  });

  test("a document that isn't the owner's is gone and untouched", async () => {
    const before = await stored(b);
    expect(await applyChange(a, mark(1, "look_again", theirs.document), "2027-01-01")).toBe("gone");
    expect(await applyChange(a, mark(2, "got_it", randomUUID()), "2027-01-01")).toBe("gone");
    expect(await applyChange(a, mark(1, null, theirs.document), "2027-01-01")).toBe("ok");
    expect(await stored(b)).toEqual(before);
  });

  test("refuses a page past the page count, for marks and highlights", async () => {
    const documentId = await secondDocument(3);
    const highlight = (page: number) => save(note({ documentId, page, rects: [{ x: 0, y: 0, w: 1, h: 1 }] }));
    expect(await applyChange(a, mark(3, "got_it", documentId), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, highlight(3), "2027-01-01")).toBe("ok");
    const before = await stored(a);
    await expect(applyChange(a, mark(4, "got_it", documentId), "2027-01-01")).rejects.toMatchObject({ code: "23514" });
    await expect(applyChange(a, highlight(4), "2027-01-01")).rejects.toMatchObject({ code: "23514" });
    expect(await stored(a)).toEqual(before);
  });
});

describe("saveSummary", () => {
  const words = (page: number, body: string, documentId = mine.document): Change => ({ type: "saveSummary", documentId, page, body });
  const summaries = async (owner = a, documentId = mine.document) => (await getStudy(owner, documentId))?.summaries;

  test("writes, replaces and, once blank, deletes the words for a page", async () => {
    expect(await applyChange(a, words(3, "Queues"), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, words(3, "Three queues"), "2027-01-01")).toBe("ok");
    expect(await summaries()).toEqual([{ page: 1, body: "made-up summary" }, { page: 3, body: "Three queues" }]);
    expect(await applyChange(a, words(3, " \n "), "2027-01-01")).toBe("ok");
    expect(await applyChange(a, words(3, ""), "2027-01-01")).toBe("ok");
    expect(await summaries()).toEqual([{ page: 1, body: "made-up summary" }]);
  });

  test("a document that isn't the owner's is gone and untouched", async () => {
    expect(await applyChange(a, words(1, "mine now", theirs.document), "2027-01-01")).toBe("gone");
    expect(await applyChange(a, words(2, "mine now", randomUUID()), "2027-01-01")).toBe("gone");
    expect(await applyChange(a, words(1, "", theirs.document), "2027-01-01")).toBe("ok");
    expect(await summaries(b, theirs.document)).toEqual([{ page: 1, body: "made-up summary" }]);
  });

  test("refuses a page past the page count", async () => {
    const documentId = await secondDocument(3);
    expect(await applyChange(a, words(3, "The end", documentId), "2027-01-01")).toBe("ok");
    await expect(applyChange(a, words(4, "Past it", documentId), "2027-01-01")).rejects.toMatchObject({ code: "23514" });
  });
});

describe("study days", () => {
  // The owner and the day are the key, so a day can't be there twice.
  async function days(owner = a) {
    const [rows = []] = await asOwner(owner, (sql) => [sql`select day::text from study_days order by day`]);
    return (rows as { day: string }[]).map((row) => row.day);
  }

  test("a saved note and a set mark each add today, once", async () => {
    expect(await applyChange(a, save(note()), "2027-01-01")).toBe("ok");
    expect(await days()).toEqual(["2027-01-01"]);
    expect(await applyChange(a, mark(2, "got_it"), "2027-01-02")).toBe("ok");
    expect(await applyChange(a, mark(2, "look_again"), "2027-01-02")).toBe("ok");
    expect(await applyChange(a, save(note()), "2027-01-02")).toBe("ok");
    expect(await days()).toEqual(["2027-01-01", "2027-01-02"]);
    expect(await days(b)).toEqual([]);
  });

  test("a written summary adds today, and a cleared one doesn't", async () => {
    await applyChange(a, { type: "saveSummary", documentId: mine.document, page: 1, body: "" }, "2027-01-01");
    expect(await days()).toEqual([]);
    await applyChange(a, { type: "saveSummary", documentId: mine.document, page: 1, body: "Queues" }, "2027-01-02");
    expect(await days()).toEqual(["2027-01-02"]);
  });

  test("the day is written in the change's own transaction", async () => {
    vi.mocked(asOwner).mockClear();
    await applyChange(a, save(note()), "2027-01-01");
    await applyChange(a, mark(2, "got_it"), "2027-01-02");
    expect(asOwner).toHaveBeenCalledTimes(2);
  });

  test("a change that is gone or refused adds nothing", async () => {
    const other = await secondDocument(3);
    const highlight = save(note({ documentId: other, page: 4, rects: [{ x: 0, y: 0, w: 1, h: 1 }] }));
    for (const change of [
      save(note({ id: theirs.note })),
      save(note({ id: mine.note, documentId: other })),
      save(note({ documentId: theirs.document })),
      save(note({ documentId: randomUUID() })),
      mark(1, "got_it", theirs.document),
    ]) {
      expect(await applyChange(a, change, "2027-01-01")).toBe("gone");
    }
    await expect(applyChange(a, highlight, "2027-01-01")).rejects.toMatchObject({ code: "23514" });
    await expect(applyChange(a, mark(4, "got_it", other), "2027-01-01")).rejects.toMatchObject({ code: "23514" });
    expect([await days(), await days(b)]).toEqual([[], []]);
  });

  test("a delete, a cleared mark and an undo add nothing", async () => {
    await applyChange(a, { type: "deleteNote", id: mine.note, documentId: mine.document }, "2027-01-01");
    await applyChange(a, mark(1, null), "2027-01-01");
    await applyChange(a, save(note({ meaning: "made-up" }), { step: 2, dueOn: "2027-02-01" }), "2027-01-01");
    expect(await days()).toEqual([]);
  });
});

describe("the route", () => {
  const post = (body: string, headers: Record<string, string> = { origin: "http://lockin.test" }) =>
    POST(new Request("http://lockin.test/api/changes", { method: "POST", headers: { host: "lockin.test", ...headers }, body }));
  const body = (change: Change, owner = a) => JSON.stringify({ owner, change, today: localToday() });

  const answers = async (response: Response, status: number) => {
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).toBe("");
  };

  test("answers 204 when saved and 409 when gone", async () => {
    const value = note();
    await answers(await post(body(save(value))), 204);
    expect(await row(value.id)).toBeDefined();
    await answers(await post(body(save(note({ id: theirs.note })))), 409);
  });

  test("checks origin, then session, then body, then owner", async () => {
    const before = await stored(a);
    getViewer.mockResolvedValue(null);
    await answers(await post("nonsense", { origin: "nonsense" }), 403);
    await answers(await post("nonsense", {}), 403);
    await answers(await post("nonsense"), 401);
    getViewer.mockResolvedValue({ id: a });
    await answers(await post("nonsense"), 400);
    await answers(await post("null"), 400);
    await answers(await post(body(save(note({ term: " " })), b)), 400);
    await answers(await post(body(save(note()), b)), 401);
    expect(await stored(a)).toEqual(before);
  });

  // A 401 would stop the queue, and the person is still signed in.
  test("answers 503, and saves and logs nothing, when the session can't be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const before = await stored(a);
    getViewer.mockResolvedValue("unreadable");
    await answers(await post(body(save(note()))), 503);
    expect(await stored(a)).toEqual(before);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  test("refuses a body that is too large, before parsing it", async () => {
    const value = note();
    await answers(await post(body(save(value)) + " ".repeat(100_000)), 400);
    expect(await row(value.id)).toBeUndefined();
    // The largest change there can be still fits.
    const rects = Array(50).fill({ x: 0.123456789012345, y: 0.123456789012345, w: 0.123456789012345, h: 0.123456789012345 });
    await answers(await post(body(save(note({ term: "\u0001".repeat(1000), meaning: "\u0001".repeat(4000), page: 1, rects })))), 204);
  });

  test("answers 400 to a change Postgres refuses, and logs only its code", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Postgres has no year 0, which the schema's date lets through.
    await answers(await post(body(save(note({ meaning: "made-up" }), { step: 1, dueOn: "0000-01-01" }))), 400);
    expect(log.mock.calls).toEqual([["changes failed 22008"]]);
    log.mockRestore();
  });

  test("answers 400 to a page past the end", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const documentId = await secondDocument(3);
    await answers(await post(body(mark(4, "got_it", documentId))), 400);
    expect(log.mock.calls).toEqual([["changes failed 23514"]]);
    log.mockRestore();
  });

  test.each(["40001", "40P01", "57014"])("answers 500 to SQLSTATE %s, so the change is retried", async (code) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(asOwner).mockRejectedValueOnce(Object.assign(new Error("made-up"), { code }));
    await answers(await post(body(save(note()))), 500);
    expect(log.mock.calls).toEqual([[`changes failed ${code}`]]);
    log.mockRestore();
  });

  // A missing grant shares its code with a row security refusal, and must not make the queue give up.
  test("answers 500 to a permission that is missing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // A real refusal: the app's role has no grant on the migrations table.
    const refusal = await asOwner(a, (sql) => [sql`select name from migrations`]).catch((error: unknown) => error);
    expect(refusal).toMatchObject({ code: "42501", message: "permission denied for table migrations" });
    vi.mocked(asOwner).mockRejectedValueOnce(refusal);
    await answers(await post(body(save(note()))), 500);
    expect(log.mock.calls).toEqual([["changes failed 42501"]]);
    log.mockRestore();
  });

  test("answers 500, with no details, to anything else", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    getViewer.mockRejectedValue(new Error("made-up secret detail"));
    await answers(await post(body(save(note()))), 500);
    expect(log.mock.calls).toEqual([["changes failed"]]);
    log.mockRestore();
  });
});
