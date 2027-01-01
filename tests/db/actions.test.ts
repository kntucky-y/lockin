import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createClassNote, updateDocument } from "@/actions/documents";
import { createSubject, updateSubject } from "@/actions/subjects";
import { asOwner } from "@/lib/db";
import { listLibrary, listSubjects } from "@/lib/queries";
import { newOwner, removeAll, seed } from "./seed";

const requireViewer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/viewer", () => ({ requireViewer }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const blue = { hue: 247, strength: 30 };
const pink = { hue: 12, strength: 34 };
const teal = { hue: 180, strength: 0 };
const GONE = { ok: false, message: "This was deleted. Refresh to see the latest." };

let a: string;
let b: string;
let mine: Awaited<ReturnType<typeof seed>>;
let theirs: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  a = newOwner();
  b = newOwner();
  mine = await seed(a);
  theirs = await seed(b);
  requireViewer.mockReset().mockResolvedValue({ id: a });
});
afterEach(() => removeAll(a, b));

const snapshot = async (owner: string) => {
  const [subjects, documents] = await asOwner(owner, (sql) => [
    sql`select id, name, hue, strength, exam_on::text from subjects order by id`,
    sql`select id, subject_id, title, last_page from documents order by id`,
  ]);
  return { subjects, documents };
};

test("creates and changes a subject and a class note, trimmed", async () => {
  const subject = await createSubject({ name: "  Made-up history  ", color: pink, icon: "atom", examOn: "2028-02-29" });
  expect(subject.ok).toBe(true);
  expect(await updateSubject({ id: subject.id!, name: "History", color: teal, icon: "atom", examOn: null })).toEqual({ ok: true });
  expect(await listSubjects(a)).toContainEqual({ id: subject.id, name: "History", color: teal, icon: "atom", examOn: null });

  const note = await createClassNote({ subjectId: subject.id!, title: " Class notes, 1 January " });
  expect(note.ok).toBe(true);
  expect((await listLibrary(a)).filter((doc) => doc.subjectId === subject.id)).toMatchObject([{ id: note.id, title: "Class notes, 1 January", isPdf: false }]);
});

test("a subject keeps its icon, and one this app doesn't know shows as a book", async () => {
  const { id } = await createSubject({ name: "Chemistry", color: blue, icon: "flask-conical", examOn: null });
  const icon = async () => (await listSubjects(a)).find((subject) => subject.id === id)?.icon;
  expect(await icon()).toBe("flask-conical");
  expect(await updateSubject({ id: id!, name: "Chemistry", color: blue, icon: "dna", examOn: null })).toEqual({ ok: true });
  expect(await icon()).toBe("dna");
  await asOwner(a, (sql) => [sql`update subjects set icon = 'skull' where id = ${id}`]);
  expect(await icon()).toBe("book-open");
});

test("updateDocument changes only what it is given", async () => {
  const other = await createSubject({ name: "Other", color: blue, icon: "atom", examOn: null });
  expect(await updateDocument({ id: mine.document, lastPage: 7 })).toEqual({ ok: true });
  expect(await updateDocument({ id: mine.document, title: "Renamed" })).toEqual({ ok: true });
  expect(await updateDocument({ id: mine.document, subjectId: other.id })).toEqual({ ok: true });
  expect((await listLibrary(a)).filter((doc) => doc.subjectId === other.id)).toMatchObject([{ title: "Renamed", lastPage: 7 }]);
});

test("staying on a page is what counts as reading", async () => {
  const readAt = async () => {
    const [rows] = await asOwner(a, (sql) => [sql`select read_at from documents where id = ${mine.document}`]);
    return (rows?.[0] as { read_at: Date | null } | undefined)?.read_at;
  };
  await updateDocument({ id: mine.document, title: "Renamed" });
  expect(await readAt()).toBeNull();
  await updateDocument({ id: mine.document, lastPage: 1 });
  const first = await readAt();
  expect(first).toBeInstanceOf(Date);
  await updateDocument({ id: mine.document, title: "Renamed again" });
  expect(await readAt()).toEqual(first);
});

test("another person's ids change nothing and say only that it was deleted", async () => {
  const before = await snapshot(b);
  const own = await snapshot(a);
  expect(await updateSubject({ id: theirs.subject, name: "Taken", color: blue, icon: "atom", examOn: null })).toEqual(GONE);
  expect(await createClassNote({ subjectId: theirs.subject, title: "Taken" })).toEqual(GONE);
  expect(await updateDocument({ id: theirs.document, title: "Taken" })).toEqual(GONE);
  expect(await updateDocument({ id: mine.document, title: "Taken", subjectId: theirs.subject })).toEqual(GONE);
  expect(await snapshot(b)).toEqual(before);
  expect(await snapshot(a)).toEqual(own);
});

describe("bad input", () => {
  const ok = { name: "Fine", color: blue, icon: "atom" as const, examOn: null };

  test.each([
    ["name", { name: "   " }],
    ["name", { name: "x".repeat(61) }],
    ["name", { name: "a\u0000b" }],
    ["color", { color: { hue: 360, strength: 30 } }],
    ["color", { color: { hue: 247, strength: 1.5 } }],
    ["color", { color: "red" as never }],
    ["icon", { icon: "skull" as never }],
    ["icon", { icon: undefined as never }],
    ["examOn", { examOn: "2027-02-29" }],
    ["examOn", { examOn: "0000-01-01" }],
    ["examOn", { examOn: "soon" }],
  ])("subject actions refuse a bad %s", async (field, bad) => {
    const before = await snapshot(a);
    for (const result of [await createSubject({ ...ok, ...bad }), await updateSubject({ id: mine.subject, ...ok, ...bad })]) {
      expect(result.ok).toBe(false);
      expect(result.fields?.[field]).toEqual(expect.any(String));
    }
    expect(await snapshot(a)).toEqual(before);
  });

  test("the edges of the limits are accepted", async () => {
    expect((await createSubject({ ...ok, name: "x".repeat(60) })).ok).toBe(true);
    expect((await createClassNote({ subjectId: mine.subject, title: "x".repeat(120) })).ok).toBe(true);
  });

  test("document actions refuse bad values", async () => {
    const before = await snapshot(a);
    for (const result of [
      await createClassNote({ subjectId: mine.subject, title: " " }),
      await createClassNote({ subjectId: mine.subject, title: "x".repeat(121) }),
      await createClassNote({ subjectId: "not-an-id", title: "Fine" }),
      await updateDocument({ id: mine.document, title: "" }),
      await updateDocument({ id: "not-an-id", title: "Fine" }),
      await updateDocument({ id: mine.document, subjectId: "not-an-id" }),
      await updateDocument({ id: mine.document, lastPage: 0 }),
      await updateSubject({ id: "not-an-id", ...ok }),
      await createSubject(null as never),
    ]) {
      expect(result.ok).toBe(false);
    }
    expect(await snapshot(a)).toEqual(before);
  });
});

test("every action checks the viewer before it writes", async () => {
  const before = await snapshot(a);
  requireViewer.mockRejectedValue(new Error("redirect /sign-in"));
  await expect(createSubject({ name: "x", color: blue, icon: "atom", examOn: null })).rejects.toThrow("redirect");
  await expect(updateSubject({ id: mine.subject, name: "x", color: blue, icon: "atom", examOn: null })).rejects.toThrow("redirect");
  await expect(createClassNote({ subjectId: mine.subject, title: "x" })).rejects.toThrow("redirect");
  await expect(updateDocument({ id: mine.document, title: "x" })).rejects.toThrow("redirect");
  expect(await snapshot(a)).toEqual(before);
});
