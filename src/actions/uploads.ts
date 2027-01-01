"use server";

import { revalidatePath } from "next/cache";
import { done, failed, gone, invalid, type ActionResult } from "@/lib/action-result";
import { asOwner } from "@/lib/db";
import { messageFor } from "@/lib/import-problems";
import { TOTAL_BYTES } from "@/lib/limits";
import { idSchema, uploadSchema } from "@/lib/schemas";
import { downloadLink, inspectObject, keyFor, removeObject, uploadLink } from "@/lib/storage";
import type { UploadLink } from "@/lib/types";
import { requireViewer } from "@/lib/viewer";

type UploadInput = { id: string; subjectId: string; title: string; pageCount: number; fileSize: number };

// May be called again with the same id until the file has arrived, which is how "Try again" works.
// No link in the answer means it already has.
export async function startUpload(input: UploadInput): Promise<ActionResult & { link?: UploadLink }> {
  const { id: owner } = await requireViewer();
  const parsed = uploadSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { id, subjectId, title, pageCount, fileSize } = parsed.data;
  const key = keyFor(owner, id);

  const [, written, found] = await asOwner(owner, (sql) => [
    // One at a time for each person, or two started together could each see room for only one.
    sql`select pg_advisory_xact_lock(hashtext('lockin:upload:' || ${owner}))`,
    sql`
      insert into documents (id, owner, subject_id, title, file_path, page_count, file_size, ready)
      select ${id}::uuid, ${owner}, s.id, ${title}, ${key}, ${pageCount}::int, ${fileSize}::int, false
      from subjects s
      where s.id = ${subjectId}
        and (select coalesce(sum(file_size), 0) from documents where id <> ${id}) + ${fileSize}::int <= ${TOTAL_BYTES}::bigint
      on conflict (id) do update
        set subject_id = excluded.subject_id, title = excluded.title, page_count = excluded.page_count,
          -- The last try's link may still be good, so its size stays counted until the real one is known.
          file_size = greatest(documents.file_size, excluded.file_size)
        where not documents.ready
      returning id`,
    sql`
      select exists (select 1 from subjects where id = ${subjectId}) as subject,
        exists (select 1 from documents where id = ${id} and ready and file_path is not null) as ready,
        (select coalesce(sum(file_size), 0)::float8 from documents where id <> ${id}) as used`,
  ]);
  if (written?.length) {
    revalidatePath("/");
    return { ok: true, link: await uploadLink(key, fileSize) };
  }
  const { subject, ready, used } = found?.[0] as { subject: boolean; ready: boolean; used: number };
  if (ready) return done;
  if (!subject) return gone;
  // Rounded down, so a nearly full account never reads as 4.0 of 4.
  const gigabytes = Math.floor((used / 1024 ** 3) * 10) / 10;
  return failed(`You've used ${gigabytes} of 4 GB. Delete a PDF you no longer need, then import this one.`);
}

export async function finishUpload(input: string): Promise<ActionResult> {
  const { id: owner } = await requireViewer();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const id = parsed.data;

  const [rows] = await asOwner(owner, (sql) => [sql`select ready from documents where id = ${id} and file_path is not null`]);
  const row = rows?.[0] as { ready: boolean } | undefined;
  if (!row) return gone;
  if (row.ready) return done;

  const key = keyFor(owner, id);
  const file = await inspectObject(key);
  if (!file) return failed(messageFor("stopped"));
  if (!file.isPdf) {
    await removeObject(key);
    await asOwner(owner, (sql) => [sql`delete from documents where id = ${id}`]);
    revalidatePath("/");
    return failed(messageFor("not-pdf"));
  }
  // What the browser claimed only decided whether to start.
  const [updated] = await asOwner(owner, (sql) => [sql`update documents set ready = true, file_size = ${file.size} where id = ${id} returning id`]);
  if (!updated?.length) {
    // Deleted in between, so nothing points at the file any more.
    await removeObject(key);
    return gone;
  }
  revalidatePath("/");
  return done;
}

export async function openPdf(input: string): Promise<ActionResult & { url?: string }> {
  const { id: owner } = await requireViewer();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const [rows] = await asOwner(owner, (sql) => [sql`select id from documents where id = ${parsed.data} and ready and file_path is not null`]);
  if (!rows?.length) return gone;
  return { ok: true, url: await downloadLink(keyFor(owner, parsed.data)) };
}
