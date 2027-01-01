import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { asOwner } from "@/lib/db";
import { getStudy, getTotals, listDocuments, listLibrary, listStudyDays, listSubjects } from "@/lib/queries";
import { newOwner, removeAll, seed } from "./seed";

let a: string;
let b: string;
let ids: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  a = newOwner();
  b = newOwner();
  ids = await seed(a);
});
afterEach(() => removeAll(a, b));

test("listSubjects returns the exam day unshifted", async () => {
  await asOwner(a, (sql) => [sql`update subjects set exam_on = '2027-03-01' where id = ${ids.subject}`]);
  expect(await listSubjects(a)).toEqual([{ id: ids.subject, name: "Made-up subject", color: { hue: 247, strength: 30 }, icon: "book-open", examOn: "2027-03-01" }]);
  expect(await listSubjects(b)).toEqual([]);
});

test("listDocuments counts notes and lists marks", async () => {
  await asOwner(a, (sql) => [
    sql`insert into notes (id, owner, document_id, term, meaning, color) values (${randomUUID()}, ${a}, ${ids.document}, 'another', 'explained', 'pink')`,
    sql`insert into page_marks (owner, document_id, page, state) values (${a}, ${ids.document}, 3, 'look_again')`,
  ]);
  expect(await listDocuments(a, ids.subject)).toEqual([
    {
      id: ids.document,
      subjectId: ids.subject,
      title: "Made-up lecture",
      isPdf: false,
      pageCount: null,
      fileSize: null,
      ready: true,
      lastPage: 1,
      createdAt: expect.any(String),
      noteCount: 2,
      toExplain: 1,
      marks: [
        { page: 1, state: "got_it" },
        { page: 3, state: "look_again" },
      ],
    },
  ]);
  expect(await listDocuments(b, ids.subject)).toEqual([]);
});

test("listLibrary returns every subject's documents, oldest first", async () => {
  await seed(b);
  const [second, later] = [randomUUID(), randomUUID()];
  await asOwner(a, (sql) => [
    sql`insert into subjects (id, owner, name, hue, strength) values (${second}, ${a}, 'Second', 10, 10)`,
    sql`insert into documents (id, owner, subject_id, title, read_at, created_at) values (${later}, ${a}, ${second}, 'Later', '2027-01-02T03:04:05Z', now() + interval '1 minute')`,
    sql`insert into page_marks (owner, document_id, page, state, marked_on) values (${a}, ${ids.document}, 3, 'look_again', '2027-01-02')`,
  ]);
  expect(await listLibrary(a)).toEqual([
    {
      id: ids.document,
      subjectId: ids.subject,
      title: "Made-up lecture",
      isPdf: false,
      pageCount: null,
      fileSize: null,
      ready: true,
      lastPage: 1,
      createdAt: expect.any(String),
      readAt: null,
      noteCount: 1,
      toExplain: 1,
      lastNote: { term: "made-up term", meaning: "", color: "yellow", page: null, rects: null },
      marks: [
        { page: 1, state: "got_it", on: null },
        { page: 3, state: "look_again", on: "2027-01-02" },
      ],
    },
    expect.objectContaining({ id: later, subjectId: second, readAt: "2027-01-02T03:04:05.000Z", noteCount: 0, toExplain: 0, lastNote: null, marks: [] }),
  ]);
  expect(await listLibrary(newOwner())).toEqual([]);
});

test("listLibrary's last note is the newest on the page being read, or else the newest", async () => {
  const add = (term: string, page: number, createdAt: string) =>
    asOwner(a, (sql) => [
      sql`insert into notes (id, owner, document_id, term, color, page, rects, created_at)
        values (${randomUUID()}, ${a}, ${ids.document}, ${term}, 'pink', ${page}, '[{"x":0,"y":0,"w":0.5,"h":0.1}]', ${createdAt})`,
    ]);
  await add("older here", 2, "2027-02-01T00:00:00Z");
  await add("newer here", 2, "2027-02-02T00:00:00Z");
  await add("newest, elsewhere", 5, "2027-02-03T00:00:00Z");
  const last = async (page: number) => {
    await asOwner(a, (sql) => [sql`update documents set last_page = ${page} where id = ${ids.document}`]);
    return (await listLibrary(a))[0]?.lastNote;
  };
  expect(await last(2)).toEqual({ term: "newer here", meaning: "", color: "pink", page: 2, rects: [{ x: 0, y: 0, w: 0.5, h: 0.1 }] });
  expect(await last(9)).toMatchObject({ term: "newest, elsewhere", page: 5 });
});

test("getStudy orders highlights by page then position, then keywords as typed", async () => {
  const add = (term: string, page: number | null, y: number, createdAt: string) =>
    asOwner(a, (sql) => [
      sql`insert into notes (id, owner, document_id, term, color, page, rects, due_on, created_at)
        values (${randomUUID()}, ${a}, ${ids.document}, ${term}, 'yellow', ${page},
          ${page === null ? null : JSON.stringify([{ x: 0, y, w: 0.5, h: 0.1 }])}::jsonb, '2027-01-02', ${createdAt})`,
    ]);
  await asOwner(a, (sql) => [sql`delete from notes where id = ${ids.note}`]);
  await add("second keyword", null, 0, "2027-01-01T02:00:00.000Z");
  await add("page two", 2, 0.1, "2027-01-01T00:00:00.000Z");
  await add("page one, lower", 1, 0.8, "2027-01-01T00:00:00.000Z");
  await add("first keyword", null, 0, "2027-01-01T01:00:00.000Z");
  await add("page one, upper", 1, 0.2, "2027-01-01T03:00:00.000Z");

  const study = await getStudy(a, ids.document);
  expect(study?.notes.map((note) => note.term)).toEqual(["page one, upper", "page one, lower", "page two", "first keyword", "second keyword"]);
  expect(study?.notes[0]).toMatchObject({ dueOn: "2027-01-02", createdAt: "2027-01-01T03:00:00.000Z", rects: [{ x: 0, y: 0.2, w: 0.5, h: 0.1 }] });
  expect(study?.subject.id).toBe(ids.subject);
  expect(study?.doc.id).toBe(ids.document);
  expect(study?.marks).toEqual([{ page: 1, state: "got_it" }]);
});

test("getStudy is null for another owner's document or a made-up address", async () => {
  expect(await getStudy(b, ids.document)).toBeNull();
  expect(await getStudy(a, "not-an-id")).toBeNull();
});

test("listStudyDays gives the owner's days as text, oldest first", async () => {
  await asOwner(a, (sql) => [sql`insert into study_days (owner, day) values (${a}, '2027-01-02'), (${a}, '2026-12-31')`]);
  await asOwner(b, (sql) => [sql`insert into study_days (owner, day) values (${b}, '2027-01-01')`]);
  expect(await listStudyDays(a)).toEqual(["2026-12-31", "2027-01-02"]);
});

test("getTotals counts only the owner's rows, and an empty meaning isn't explained", async () => {
  await seed(b);
  await asOwner(a, (sql) => [
    sql`insert into notes (id, owner, document_id, term, meaning, color) values (${randomUUID()}, ${a}, ${ids.document}, 'another', 'explained', 'pink')`,
    sql`insert into page_marks (owner, document_id, page, state) values (${a}, ${ids.document}, 2, 'look_again'), (${a}, ${ids.document}, 3, 'look_again')`,
  ]);
  expect(await getTotals(a)).toEqual({ explained: 1, gotIt: 1, lookAgain: 2 });
  await removeAll(a);
  expect(await getTotals(a)).toEqual({ explained: 0, gotIt: 0, lookAgain: 0 });
});
