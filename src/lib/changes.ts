import "server-only";
import { asOwner, type Sql } from "@/lib/db";
import type { Change } from "@/lib/schemas";

// True for a document of the owner's that has this page. A class note has no count to be past.
const hasPage = (sql: Sql, documentId: string, page: number | null) => sql`
  select 1 from documents d
  where d.id = ${documentId} and (${page}::int is null or d.page_count is null or ${page}::int <= d.page_count)`;

// `applied` says whether a row was written: none means the document or note isn't the owner's, or the page is past the end.
// A `day` of null records no study day.
async function write(owner: string, documentId: string, page: number | null, day: string | null, query: (sql: Sql) => ReturnType<Sql>) {
  const [documents = [], applied = []] = await asOwner(owner, (sql) => [
    sql`select page_count as "pageCount" from documents where id = ${documentId}`,
    // One statement, so the day comes only from a row the change really wrote.
    sql`
      with stored as (${query(sql)}), studied as (
        insert into study_days (owner, day)
        select ${owner}, ${day}::date from stored where ${day}::date is not null
        on conflict do nothing
      )
      select * from stored`,
  ]);
  if (applied.length > 0) return "ok";
  const pageCount = (documents[0] as { pageCount: number | null } | undefined)?.pageCount;
  // Carries Postgres's own code for a failed check, so the route answers as it does for those.
  if (page !== null && pageCount != null && page > pageCount) throw Object.assign(new Error("page past the end"), { code: "23514" });
  return "gone";
}

async function apply(owner: string, change: Change, today: string): Promise<"ok" | "gone"> {
  if (change.type === "saveNote") {
    const { note, restore } = change;
    // Stored as empty, so "no meaning yet" is one value everywhere.
    const meaning = note.meaning.trim() === "" ? "" : note.meaning;
    // A restore can ride on a later edit, so the meaning decides whether there is a date at all.
    const dueOn = meaning ? (restore?.dueOn ?? today) : null;
    const rects = note.rects && JSON.stringify(note.rects);
    // An undo puts back work that was already counted.
    return write(owner, note.documentId, note.page, restore ? null : today, (sql) => sql`
      insert into notes (id, owner, document_id, term, meaning, color, page, rects, boxed, step, due_on, created_at)
      select ${note.id}::uuid, ${owner}, ${note.documentId}::uuid, ${note.term}, ${meaning}, ${note.color},
        ${note.page}::int, ${rects}::jsonb, ${note.boxed}::boolean, ${restore?.step ?? 0}::int, ${dueOn}::date, ${note.createdAt}::timestamptz
      where exists (${hasPage(sql, note.documentId, note.page)})
      -- Not boxed: a change from before boxes says nothing of it, and must not turn one into a highlight.
      on conflict (id) do update set
        term = excluded.term, meaning = excluded.meaning, color = excluded.color, page = excluded.page,
        rects = excluded.rects, updated_at = now(),
        step = case when ${restore !== undefined}::boolean then excluded.step else notes.step end,
        due_on = case
          when ${restore?.dueOn != null}::boolean or excluded.meaning = '' or notes.meaning = '' then excluded.due_on
          else coalesce(notes.due_on, excluded.due_on)
        end
      where notes.document_id = excluded.document_id
      returning id`);
  }

  if (change.type === "deleteNote") {
    const [elsewhere = []] = await asOwner(owner, (sql) => [
      sql`select 1 from notes where id = ${change.id} and document_id <> ${change.documentId}`,
      sql`delete from notes where id = ${change.id} and document_id = ${change.documentId}`,
    ]);
    return elsewhere.length > 0 ? "gone" : "ok";
  }

  if (change.type === "saveSummary") {
    const { documentId, page, body } = change;
    if (body.trim() === "") {
      await asOwner(owner, (sql) => [sql`delete from page_summaries where document_id = ${documentId} and page = ${page}`]);
      return "ok";
    }
    return write(owner, documentId, page, today, (sql) => sql`
      insert into page_summaries (owner, document_id, page, body)
      select ${owner}, ${documentId}::uuid, ${page}::int, ${body}
      where exists (${hasPage(sql, documentId, page)})
      on conflict (document_id, page) do update set body = excluded.body
      returning page`);
  }

  const { documentId, page, state } = change;
  if (state === null) {
    await asOwner(owner, (sql) => [sql`delete from page_marks where document_id = ${documentId} and page = ${page}`]);
    return "ok";
  }
  return write(owner, documentId, page, today, (sql) => sql`
    insert into page_marks (owner, document_id, page, state, marked_on)
    select ${owner}, ${documentId}::uuid, ${page}::int, ${state}, ${today}::date
    where exists (${hasPage(sql, documentId, page)})
    on conflict (document_id, page) do update set state = excluded.state,
      -- Sent twice, it is still the page of the first day.
      marked_on = case when page_marks.state = excluded.state then page_marks.marked_on else excluded.marked_on end
    returning page`);
}

export async function applyChange(owner: string, change: Change, today: string): Promise<"ok" | "gone"> {
  try {
    return await apply(owner, change, today);
  } catch (error) {
    // The document went while we wrote, or the note id is a row that isn't this owner's.
    // A missing grant is 42501 too, and that one has to be retried and logged.
    const { code, message } = error as { code?: unknown; message?: string };
    if (code === "23503" || (code === "42501" && message?.includes("row-level security"))) return "gone";
    throw error;
  }
}
