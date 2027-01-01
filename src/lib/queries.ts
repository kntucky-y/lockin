import "server-only";
import { z } from "zod";
import { compareNotes } from "@/lib/apply-pending";
import { asOwner } from "@/lib/db";
import { SUBJECT_ICONS } from "@/lib/subject-icons";
import type { Doc, LibraryDoc, PageMark, StudyData, Subject } from "@/lib/types";

const color = z.enum(["yellow", "blue", "pink"]);
// The same form the browser sends back.
const instant = z.date().transform((date) => date.toISOString());

const subjectColor = z.object({ hue: z.number(), strength: z.number() });
const subject = z.object({
  id: z.string(),
  name: z.string(),
  color: subjectColor,
  // One a newer version saved still shows as something here.
  icon: z.enum(SUBJECT_ICONS).catch("book-open"),
  examOn: z.string().nullable(),
});
const doc = z.object({
  id: z.string(),
  subjectId: z.string(),
  title: z.string(),
  isPdf: z.boolean(),
  pageCount: z.number().nullable(),
  fileSize: z.number().nullable(),
  ready: z.boolean(),
  lastPage: z.number(),
  createdAt: instant,
});
const listed = doc.extend({ noteCount: z.number(), toExplain: z.number() });
const note = z.object({
  id: z.string(),
  documentId: z.string(),
  term: z.string(),
  meaning: z.string(),
  color,
  page: z.number().nullable(),
  rects: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })).nullable(),
  step: z.number(),
  dueOn: z.string().nullable(),
  createdAt: instant,
});
const mark = z.object({ page: z.number(), state: z.enum(["got_it", "look_again"]) });
const libraryDoc = listed.extend({
  readAt: instant.nullable(),
  lastNote: note.pick({ term: true, meaning: true, color: true, page: true, rects: true }).nullable(),
});

// Ids come from the address bar, and Postgres errors on one that isn't a uuid.
const isId = (value: string) => z.guid().safeParse(value).success;

export async function listSubjects(owner: string): Promise<Subject[]> {
  const [rows] = await asOwner(owner, (sql) => [
    sql`select id, name, json_build_object('hue', hue, 'strength', strength) as color, icon, exam_on::text as "examOn" from subjects order by created_at, id`,
  ]);
  return z.array(subject).parse(rows);
}

export async function listDocuments(
  owner: string,
  subjectId: string,
): Promise<Array<Doc & { marks: PageMark[]; toExplain: number; noteCount: number }>> {
  if (!isId(subjectId)) return [];
  const [docs, marks] = await asOwner(owner, (sql) => [
    sql`
      select d.id, d.subject_id as "subjectId", d.title, d.file_path is not null as "isPdf",
        d.page_count as "pageCount", d.file_size as "fileSize", d.ready, d.last_page as "lastPage", d.created_at as "createdAt",
        count(n.id)::int as "noteCount", count(n.id) filter (where n.meaning = '')::int as "toExplain"
      from documents d left join notes n on n.document_id = d.id
      where d.subject_id = ${subjectId}
      group by d.id
      order by d.created_at, d.id`,
    sql`
      select m.document_id as "documentId", m.page, m.state
      from page_marks m join documents d on d.id = m.document_id
      where d.subject_id = ${subjectId}
      order by m.page`,
  ]);
  const byDocument = Map.groupBy(z.array(mark.extend({ documentId: z.string() })).parse(marks), (row) => row.documentId);
  return z
    .array(listed)
    .parse(docs)
    .map((item) => ({ ...item, marks: (byDocument.get(item.id) ?? []).map(({ page, state }) => ({ page, state })) }));
}

/** Every subject's documents, so the Library can turn from one to another without asking again. */
// shortcut: all documents and marks at once. Load by subject if one person's ever pass a few thousand.
export async function listLibrary(owner: string): Promise<LibraryDoc[]> {
  const [docs, marks] = await asOwner(owner, (sql) => [
    sql`
      select d.id, d.subject_id as "subjectId", d.title, d.file_path is not null as "isPdf", d.page_count as "pageCount",
        d.file_size as "fileSize", d.ready, d.last_page as "lastPage", d.created_at as "createdAt", d.read_at as "readAt",
        counted."noteCount", counted."toExplain", last.note as "lastNote"
      from documents d
      cross join lateral (
        select count(*)::int as "noteCount", count(*) filter (where n.meaning = '')::int as "toExplain"
        from notes n where n.document_id = d.id
      ) counted
      left join lateral (
        select json_build_object('term', n.term, 'meaning', n.meaning, 'color', n.color, 'page', n.page, 'rects', n.rects) as note
        from notes n where n.document_id = d.id
        -- The page being read first, since its picture is what the note is shown beside.
        order by (n.page is not distinct from d.last_page) desc, n.created_at desc, n.id
        limit 1
      ) last on true
      order by d.created_at, d.id`,
    sql`select document_id as "documentId", page, state, marked_on::text as "on" from page_marks order by page`,
  ]);
  const byDocument = Map.groupBy(z.array(mark.extend({ documentId: z.string(), on: z.string().nullable() })).parse(marks), (row) => row.documentId);
  return z
    .array(libraryDoc)
    .parse(docs)
    .map((item) => ({ ...item, marks: (byDocument.get(item.id) ?? []).map(({ page, state, on }) => ({ page, state, on })) }));
}

export async function getStudy(owner: string, documentId: string): Promise<StudyData | null> {
  if (!isId(documentId)) return null;
  const [docs, subjects, notes, marks] = await asOwner(owner, (sql) => [
    sql`
      select id, subject_id as "subjectId", title, file_path is not null as "isPdf", page_count as "pageCount",
        file_size as "fileSize", ready, last_page as "lastPage", created_at as "createdAt"
      from documents where id = ${documentId}`,
    sql`
      select s.id, s.name, json_build_object('hue', s.hue, 'strength', s.strength) as color, s.icon, s.exam_on::text as "examOn"
      from subjects s join documents d on d.subject_id = s.id
      where d.id = ${documentId}`,
    sql`
      select id, document_id as "documentId", term, meaning, color, page, rects, step, due_on::text as "dueOn", created_at as "createdAt"
      from notes where document_id = ${documentId}`,
    sql`select page, state from page_marks where document_id = ${documentId} order by page`,
  ]);
  const [found] = z.array(doc).parse(docs);
  const [parent] = z.array(subject).parse(subjects);
  if (!found || !parent) return null;
  return { doc: found, subject: parent, notes: z.array(note).parse(notes).sort(compareNotes), marks: z.array(mark).parse(marks) };
}

// shortcut: every day goes to the browser, a few hundred short strings a year. Count in SQL if that grows.
export async function listStudyDays(owner: string): Promise<string[]> {
  const [rows] = await asOwner(owner, (sql) => [sql`select day::text from study_days order by study_days.day`]);
  return z.array(z.object({ day: z.string() })).parse(rows).map((row) => row.day);
}

export async function getTotals(owner: string): Promise<{ explained: number; gotIt: number; lookAgain: number }> {
  const [rows = []] = await asOwner(owner, (sql) => [
    sql`
      select (select count(*)::int from notes where meaning <> '') as explained,
        (select count(*)::int from page_marks where state = 'got_it') as "gotIt",
        (select count(*)::int from page_marks where state = 'look_again') as "lookAgain"`,
  ]);
  return z.object({ explained: z.number(), gotIt: z.number(), lookAgain: z.number() }).parse(rows[0]);
}
