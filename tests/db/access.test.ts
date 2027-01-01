import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { asOwner, type Sql } from "@/lib/db";
import { newOwner, removeAll, seed } from "./seed";

let a: string;
let b: string;
let ids: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  a = newOwner();
  b = newOwner();
  ids = await seed(a);
});
afterEach(() => removeAll(a, b));

const run = (owner: string, query: (sql: Sql) => ReturnType<Sql>) => asOwner(owner, (sql) => [query(sql)]);

const readAll = (sql: Sql) => [
  sql`select id from subjects`,
  sql`select id from documents`,
  sql`select id from notes`,
  sql`select page from page_marks`,
  sql`select page from page_summaries`,
  sql`select day from study_days`,
];

test("the app role can't skip row security", async () => {
  const [role] = await run(a, (sql) => sql`select rolbypassrls, rolsuper from pg_roles where rolname = current_user`);
  expect(role).toEqual([{ rolbypassrls: false, rolsuper: false }]);
});

test("the app role has nothing beyond its own tables", async () => {
  const [rights] = await run(
    a,
    (sql) => sql`
      select
        has_table_privilege('public.migrations', 'select, insert, update, delete') as migrations,
        -- Truncate ignores row security.
        has_table_privilege('public.subjects', 'truncate')
          or has_table_privilege('public.documents', 'truncate')
          or has_table_privilege('public.notes', 'truncate')
          or has_table_privilege('public.page_marks', 'truncate')
          or has_table_privilege('public.page_summaries', 'truncate')
          or has_table_privilege('public.study_days', 'truncate') as truncate,
        has_schema_privilege('public', 'create') as create_in_public,
        has_database_privilege(current_database(), 'create') as create_in_database,
        coalesce((select has_schema_privilege(oid, 'usage, create') from pg_namespace where nspname = 'neon_auth'), false) as neon_auth`,
  );
  expect(rights).toEqual([{ migrations: false, truncate: false, create_in_public: false, create_in_database: false, neon_auth: false }]);
});

test("asOwner refuses an empty owner", async () => {
  await expect(asOwner("", readAll)).rejects.toThrow("owner");
});

test("without an owner nothing is visible", async () => {
  // A connection that never sets app.user_id, which asOwner can't make.
  const sql = neon(process.env.DATABASE_URL ?? "");
  await run(a, (own) => own`insert into study_days (owner, day) values (${a}, '2027-01-01')`);
  try {
    expect(await sql.transaction(readAll(sql))).toEqual([[], [], [], [], [], []]);
    const [, ...emptied] = await sql.transaction([sql`select set_config('app.user_id', '', true)`, ...readAll(sql)]);
    expect(emptied).toEqual([[], [], [], [], [], []]);
  } finally {
    // The app can't delete these, and removeAll works as the app.
    await neon(process.env.DATABASE_URL_OWNER ?? "")`delete from study_days where owner = ${a}`;
  }
  await expect(
    sql.transaction([
      sql`select set_config('app.user_id', '', true)`,
      sql`insert into subjects (owner, name, hue, strength) values ('', 'x', 247, 30)`,
    ]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    sql.transaction([sql`select set_config('app.user_id', '', true)`, sql`insert into study_days (owner, day) values ('', '2027-01-01')`]),
  ).rejects.toMatchObject({ code: "42501" });
});

test("the table itself refuses an empty owner", async () => {
  // The owner role skips the policies, which leaves only the column's check.
  const sql = neon(process.env.DATABASE_URL_OWNER ?? "");
  await expect(
    // The division always fails, so a row that gets past the check is still rolled back.
    sql.transaction([sql`insert into subjects (owner, name, hue, strength) values ('', 'x', 247, 30)`, sql`select 1 / 0`]),
  ).rejects.toMatchObject({ code: "23514" });
});

test("one owner can't read, change or delete another's rows", async () => {
  expect(await asOwner(b, readAll)).toEqual([[], [], [], [], [], []]);
  const changed = await asOwner(b, (sql) => [
    sql`update subjects set name = 'taken' where id = ${ids.subject} returning id`,
    sql`update documents set title = 'taken' where id = ${ids.document} returning id`,
    sql`update notes set meaning = 'taken' where id = ${ids.note} returning id`,
    sql`update page_marks set state = 'look_again' where document_id = ${ids.document} returning page`,
    sql`delete from page_marks where document_id = ${ids.document} returning page`,
    sql`update page_summaries set body = 'taken' where document_id = ${ids.document} returning page`,
    sql`delete from page_summaries where document_id = ${ids.document} returning page`,
    sql`delete from notes where id = ${ids.note} returning id`,
    sql`delete from documents where id = ${ids.document} returning id`,
    sql`delete from subjects where id = ${ids.subject} returning id`,
  ]);
  expect(changed).toEqual(Array(10).fill([]));
  expect((await asOwner(a, readAll)).map((rows) => rows.length)).toEqual([1, 1, 1, 1, 1, 0]);
});

describe("a row can't claim another owner", () => {
  const refused = { code: "42501" };
  let theirs: typeof ids;

  // Their real parent ids, so no foreign key can stand in for a missing policy.
  beforeEach(async () => {
    theirs = await seed(b);
  });

  test.each<[string, (sql: Sql) => ReturnType<Sql>]>([
    ["subjects", (sql) => sql`insert into subjects (owner, name, hue, strength) values (${b}, 'x', 247, 30)`],
    ["documents", (sql) => sql`insert into documents (owner, subject_id, title) values (${b}, ${theirs.subject}, 'x')`],
    ["notes", (sql) => sql`insert into notes (id, owner, document_id, term, color) values (${randomUUID()}, ${b}, ${theirs.document}, 'x', 'pink')`],
    ["page_marks", (sql) => sql`insert into page_marks (owner, document_id, page, state) values (${b}, ${theirs.document}, 2, 'got_it')`],
    ["page_summaries", (sql) => sql`insert into page_summaries (owner, document_id, page, body) values (${b}, ${theirs.document}, 2, 'x')`],
  ])("on insert into %s", async (_table, query) => {
    await expect(run(a, query)).rejects.toMatchObject(refused);
  });

  // No where clause: with one, Postgres also checks the new row against `using`, which would hide a weak `with check`.
  test.each<[string, (sql: Sql) => ReturnType<Sql>]>([
    ["subjects", (sql) => sql`update subjects set owner = ${b}`],
    ["documents", (sql) => sql`update documents set owner = ${b}, subject_id = ${theirs.subject}`],
    ["notes", (sql) => sql`update notes set owner = ${b}, document_id = ${theirs.document}`],
    ["page_marks", (sql) => sql`update page_marks set owner = ${b}, document_id = ${theirs.document}, page = 2`],
    ["page_summaries", (sql) => sql`update page_summaries set owner = ${b}, document_id = ${theirs.document}, page = 2`],
  ])("on update of %s", async (_table, query) => {
    await expect(run(a, query)).rejects.toMatchObject(refused);
  });
});

describe("nothing can attach to another owner's rows", () => {
  const refused = { code: "23503" };

  test("a document to a subject", async () => {
    await expect(
      run(b, (sql) => sql`insert into documents (owner, subject_id, title) values (${b}, ${ids.subject}, 'x')`),
    ).rejects.toMatchObject(refused);
  });

  test("a note to a document", async () => {
    await expect(
      run(b, (sql) => sql`insert into notes (id, owner, document_id, term, color) values (${randomUUID()}, ${b}, ${ids.document}, 'x', 'pink')`),
    ).rejects.toMatchObject(refused);
  });

  test("a mark to a document", async () => {
    await expect(
      run(b, (sql) => sql`insert into page_marks (owner, document_id, page, state) values (${b}, ${ids.document}, 2, 'got_it')`),
    ).rejects.toMatchObject(refused);
  });

  test("a summary to a document", async () => {
    await expect(
      run(b, (sql) => sql`insert into page_summaries (owner, document_id, page, body) values (${b}, ${ids.document}, 2, 'x')`),
    ).rejects.toMatchObject(refused);
  });

  test("an own note moved to another's document", async () => {
    const own = await seed(b);
    await expect(run(b, (sql) => sql`update notes set document_id = ${ids.document} where id = ${own.note}`)).rejects.toMatchObject(refused);
  });
});

test("deleting a subject removes its documents, notes, marks and summaries", async () => {
  await run(a, (sql) => sql`delete from subjects where id = ${ids.subject}`);
  expect(await asOwner(a, readAll)).toEqual([[], [], [], [], [], []]);
});

test("a PDF needs path, page count and size together", async () => {
  const path = `${a}/${ids.document}.pdf`;
  for (const [file, pages, size] of [
    [path, null, null],
    [null, 3, null],
    [null, null, 100],
  ]) {
    await expect(
      run(a, (sql) => sql`update documents set file_path = ${file}, page_count = ${pages}, file_size = ${size} where id = ${ids.document}`),
    ).rejects.toMatchObject({ code: "23514" });
  }
  const [saved] = await run(
    a,
    (sql) => sql`update documents set file_path = ${path}, page_count = 3, file_size = 100 where id = ${ids.document} returning id`,
  );
  expect(saved).toHaveLength(1);
});

test("the database holds the spec's limits", async () => {
  const box = { x: 0, y: 0, w: 1, h: 1 };
  const rects = (value: unknown) => (sql: Sql) => sql`update notes set page = 1, rects = ${JSON.stringify(value)}::jsonb where id = ${ids.note}`;
  const bad: Array<(sql: Sql) => ReturnType<Sql>> = [
    (sql) => sql`update subjects set name = '' where id = ${ids.subject}`,
    (sql) => sql`update subjects set name = ${"x".repeat(61)} where id = ${ids.subject}`,
    (sql) => sql`update subjects set hue = -1 where id = ${ids.subject}`,
    (sql) => sql`update subjects set hue = 360 where id = ${ids.subject}`,
    (sql) => sql`update subjects set strength = -1 where id = ${ids.subject}`,
    (sql) => sql`update subjects set strength = 101 where id = ${ids.subject}`,
    (sql) => sql`update documents set title = ${"x".repeat(121)} where id = ${ids.document}`,
    (sql) => sql`update documents set last_page = 0 where id = ${ids.document}`,
    (sql) => sql`update documents set file_path = ${`${b}/${ids.document}.pdf`}, page_count = 3, file_size = 100 where id = ${ids.document}`,
    (sql) => sql`update documents set file_path = ${`${a}/${ids.document}.pdf`}, page_count = 3, file_size = ${50 * 1024 * 1024 + 1} where id = ${ids.document}`,
    (sql) => sql`update notes set term = '' where id = ${ids.note}`,
    (sql) => sql`update notes set term = ${"x".repeat(1001)} where id = ${ids.note}`,
    (sql) => sql`update notes set meaning = ${"x".repeat(4001)} where id = ${ids.note}`,
    (sql) => sql`update notes set step = 5 where id = ${ids.note}`,
    (sql) => sql`update notes set page = 1 where id = ${ids.note}`,
    rects([]),
    rects(Array(51).fill(box)),
    rects({}),
    rects([{ ...box, x: 1.5 }]),
    rects([box, { x: 0, y: 0, w: 1 }]),
    // A box around a diagram is one box, so never a keyword.
    (sql) => sql`update notes set boxed = true where id = ${ids.note}`,
    (sql) => sql`update notes set boxed = true, page = 1, rects = ${JSON.stringify([box, box])}::jsonb where id = ${ids.note}`,
    (sql) => sql`update subjects set icon = '' where id = ${ids.subject}`,
    (sql) => sql`update subjects set icon = 'Book Open' where id = ${ids.subject}`,
    (sql) => sql`update page_summaries set page = 0 where document_id = ${ids.document}`,
    (sql) => sql`update page_summaries set body = '' where document_id = ${ids.document}`,
    (sql) => sql`update page_summaries set body = ${"x".repeat(501)} where document_id = ${ids.document}`,
    (sql) => sql`update page_marks set page = 5001 where document_id = ${ids.document}`,
    (sql) => sql`update page_marks set state = 'maybe' where document_id = ${ids.document}`,
  ];
  for (const query of bad) await expect(run(a, query)).rejects.toMatchObject({ code: "23514" });
  await run(a, rects(Array(50).fill(box)));
  await run(a, (sql) => sql`update notes set boxed = true, rects = ${JSON.stringify([box])}::jsonb where id = ${ids.note}`);
  await run(a, (sql) => sql`update page_summaries set body = ${"x".repeat(500)} where document_id = ${ids.document}`);
});

describe("study days", () => {
  const add = (sql: Sql, owner: string) => sql`insert into study_days (owner, day) values (${owner}, '2027-01-01') returning day`;
  // The app can't delete them, so the owner's connection cleans up.
  afterEach(async () => {
    await neon(process.env.DATABASE_URL_OWNER ?? "")`delete from study_days where owner in (${a}, ${b})`;
  });

  test("one owner can't read or add another's", async () => {
    await run(a, (sql) => add(sql, a));
    const [theirs] = await run(b, (sql) => sql`select day from study_days`);
    expect(theirs).toEqual([]);
    await expect(run(b, (sql) => add(sql, a))).rejects.toThrow(/row-level security/);
    const [mine] = await run(a, (sql) => sql`select owner from study_days`);
    expect(mine).toEqual([{ owner: a }]);
  });

  test.each<[string, (sql: Sql) => ReturnType<Sql>]>([
    ["update", (sql) => sql`update study_days set day = '2027-01-02'`],
    ["delete", (sql) => sql`delete from study_days`],
  ])("the app can't %s them", async (_, query) => {
    await run(a, (sql) => add(sql, a));
    await expect(run(a, query)).rejects.toThrow(/permission denied/);
  });
});
