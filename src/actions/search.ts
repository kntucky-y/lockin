"use server";

import { z } from "zod";
import { asOwner } from "@/lib/db";
import { querySchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

const hit = z.object({ noteId: z.string(), documentId: z.string(), documentTitle: z.string(), term: z.string(), meaning: z.string() });
export type Hit = z.infer<typeof hit>;

// An action, so what someone looks for never lands in an address or a log of them.
export async function searchNotes(input: string): Promise<Hit[]> {
  const { id: owner } = await requireViewer();
  const query = querySchema.safeParse(input).data;
  if (!query) return [];
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const [rows] = await asOwner(owner, (sql) => [
    sql`
      select n.id as "noteId", d.id as "documentId", d.title as "documentTitle", n.term, n.meaning
      from notes n join documents d on d.id = n.document_id
      where n.term ilike ${pattern} or n.meaning ilike ${pattern}
      order by n.created_at desc, n.id
      limit 50`,
  ]);
  return z.array(hit).parse(rows);
}
