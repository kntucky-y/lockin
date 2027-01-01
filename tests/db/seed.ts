import { randomUUID } from "node:crypto";
import { asOwner } from "@/lib/db";

export const newOwner = () => `test-${randomUUID()}`;

// One row in each of the four tables.
export async function seed(owner: string) {
  const ids = { subject: randomUUID(), document: randomUUID(), note: randomUUID() };
  await asOwner(owner, (sql) => [
    sql`insert into subjects (id, owner, name, hue, strength) values (${ids.subject}, ${owner}, 'Made-up subject', 247, 30)`,
    sql`insert into documents (id, owner, subject_id, title) values (${ids.document}, ${owner}, ${ids.subject}, 'Made-up lecture')`,
    sql`insert into notes (id, owner, document_id, term, color) values (${ids.note}, ${owner}, ${ids.document}, 'made-up term', 'yellow')`,
    sql`insert into page_marks (owner, document_id, page, state) values (${owner}, ${ids.document}, 1, 'got_it')`,
  ]);
  return ids;
}

// Everything else cascades from the subject.
export async function removeAll(...owners: string[]) {
  for (const owner of owners) await asOwner(owner, (sql) => [sql`delete from subjects where owner = ${owner}`]);
}
