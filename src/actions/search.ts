"use server";

import { z } from "zod";
import { asOwner } from "@/lib/db";
import { querySchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

// What was found is a note, or a page's summary, which has no note.
const hit = z.object({ noteId: z.string().nullable(), page: z.number().nullable(), documentId: z.string(), documentTitle: z.string(), term: z.string(), meaning: z.string() });
export type Hit = z.infer<typeof hit>;

// An action, so what someone looks for never lands in an address or a log of them.
export async function searchNotes(input: string): Promise<Hit[]> {
  const { id: owner } = await requireViewer();
  const query = querySchema.safeParse(input).data;
  if (!query) return [];
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const [rows] = await asOwner(owner, (sql) => [
    sql`
      select f."noteId", f.page, d.id as "documentId", d.title as "documentTitle", f.term, f.meaning
      from (
        select id as "noteId", document_id, page, term, meaning, created_at
        from notes where term ilike ${pattern} or meaning ilike ${pattern}
        union all
        select null, document_id, page, 'Page ' || page, body, null
        from page_summaries where body ilike ${pattern}
      ) f join documents d on d.id = f.document_id
      -- A summary has no date, so those come last, by document and page.
      order by f.created_at desc nulls last, d.created_at desc, f.page, f."noteId"
      limit 50`,
  ]);
  return z.array(hit).parse(rows);
}
