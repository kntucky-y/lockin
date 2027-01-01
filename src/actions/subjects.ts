"use server";

import { revalidatePath } from "next/cache";
import { done, gone, invalid, notDeleted, type ActionResult } from "@/lib/action-result";
import { asOwner } from "@/lib/db";
import { idSchema, newSubjectSchema, subjectSchema } from "@/lib/schemas";
import { keyFor, removeObject } from "@/lib/storage";
import type { SubjectColor } from "@/lib/types";
import { requireViewer } from "@/lib/viewer";

type SubjectInput = { name: string; color: SubjectColor; examOn: string | null };

export async function createSubject(input: SubjectInput): Promise<ActionResult & { id?: string }> {
  const { id: owner } = await requireViewer();
  const parsed = newSubjectSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { name, color, examOn } = parsed.data;

  const [rows] = await asOwner(owner, (sql) => [
    sql`insert into subjects (owner, name, hue, strength, exam_on) values (${owner}, ${name}, ${color.hue}, ${color.strength}, ${examOn}) returning id`,
  ]);
  revalidatePath("/");
  return { ok: true, id: (rows?.[0] as { id: string }).id };
}

export async function updateSubject(input: SubjectInput & { id: string }): Promise<ActionResult> {
  const { id: owner } = await requireViewer();
  const parsed = subjectSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { id, name, color, examOn } = parsed.data;

  const [rows] = await asOwner(owner, (sql) => [
    sql`update subjects set name = ${name}, hue = ${color.hue}, strength = ${color.strength}, exam_on = ${examOn} where id = ${id} returning id`,
  ]);
  if (!rows?.length) return gone;
  revalidatePath("/");
  return done;
}

export async function deleteSubject(input: string): Promise<ActionResult> {
  const { id: owner } = await requireViewer();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const id = parsed.data;

  const [files] = await asOwner(owner, (sql) => [sql`select id from documents where subject_id = ${id} and file_path is not null`]);
  // Files first, for the same reason as one document's.
  try {
    await Promise.all((files as { id: string }[]).map((file) => removeObject(keyFor(owner, file.id))));
  } catch {
    return notDeleted;
  }
  await asOwner(owner, (sql) => [sql`delete from subjects where id = ${id}`]);
  revalidatePath("/");
  return done;
}
