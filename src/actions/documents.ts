"use server";

import { revalidatePath } from "next/cache";
import { done, gone, invalid, type ActionResult } from "@/lib/action-result";
import { asOwner } from "@/lib/db";
import { classNoteSchema, documentSchema } from "@/lib/schemas";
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
        last_page = coalesce(${lastPage}::int, last_page)
      where id = ${id} and (${subjectId}::uuid is null or exists (select 1 from subjects where id = ${subjectId}::uuid))
      returning id`,
  ]);
  if (!rows?.length) return gone;
  revalidatePath("/");
  return done;
}
