"use server";

import { revalidatePath } from "next/cache";
import { done, gone, invalid, type ActionResult } from "@/lib/action-result";
import { asOwner } from "@/lib/db";
import { newSubjectSchema, subjectSchema } from "@/lib/schemas";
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
