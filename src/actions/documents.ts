"use server";

import { revalidatePath } from "next/cache";
import { done, gone, invalid, notDeleted, type ActionResult } from "@/lib/action-result";
import { asOwner } from "@/lib/db";
import { classNoteSchema, documentSchema, idSchema } from "@/lib/schemas";
import { keyFor, removeObject } from "@/lib/storage";
import { requireViewer } from "@/lib/viewer";

export async function createClassNote(input: { subjectId: string; title: string }): Promise<ActionResult & { id?: string }> {
  const { id: owner } = await requireViewer();
  const parsed = classNoteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { subjectId, title } = parsed.data;

  // Selecting from subjects means a subject row security hides gets no document.
  const [rows] = await asOwner(owner, (sql) => [
    sql`insert into documents (owner, subject_id, title) select ${owner}, id, ${title} from subjects where id = ${subjectId} returning id`,
  ]);
  const created = rows?.[0] as { id: string } | undefined;
  if (!created) return gone;
  revalidatePath("/");
  return { ok: true, id: created.id };
}

export async function updateDocument(input: { id: string; title?: string; subjectId?: string; lastPage?: number }): Promise<ActionResult> {
  const { id: owner } = await requireViewer();
  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { id, title = null, subjectId = null, lastPage = null } = parsed.data;

  const [rows] = await asOwner(owner, (sql) => [
    sql`
      update documents set title = coalesce(${title}, title), subject_id = coalesce(${subjectId}::uuid, subject_id),
        last_page = coalesce(${lastPage}::int, last_page),
        read_at = case when ${lastPage}::int is null then read_at else now() end
      where id = ${id} and (${subjectId}::uuid is null or exists (select 1 from subjects where id = ${subjectId}::uuid))
      returning id`,
  ]);
  if (!rows?.length) return gone;
  // The last page is saved each time the reader pauses. The Library asks for it when someone comes back.
  if (title !== null || subjectId !== null) revalidatePath("/");
  return done;
}

export async function deleteDocument(input: string): Promise<ActionResult> {
  const { id: owner } = await requireViewer();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const id = parsed.data;

  const [rows] = await asOwner(owner, (sql) => [sql`select file_path is not null as "isPdf" from documents where id = ${id}`]);
  const row = rows?.[0] as { isPdf: boolean } | undefined;
  // The file first: a file left without its row would take up space nobody can see.
  try {
    if (row?.isPdf) await removeObject(keyFor(owner, id));
  } catch {
    return notDeleted;
  }
  await asOwner(owner, (sql) => [sql`delete from documents where id = ${id}`]);
  revalidatePath("/");
  return done;
}
