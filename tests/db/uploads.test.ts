import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { deleteDocument } from "@/actions/documents";
import { deleteSubject } from "@/actions/subjects";
import { finishUpload, openPdf, startUpload } from "@/actions/uploads";
import { asOwner } from "@/lib/db";
import { MAX_FILE_BYTES } from "@/lib/limits";
import * as storage from "@/lib/storage";
import type { UploadLink } from "@/lib/types";
import { makePdf } from "../fixtures/make-pdf";
import { newOwner, removeAll, seed } from "./seed";

const requireViewer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/viewer", () => ({ requireViewer }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const GONE = { ok: false, message: "This was deleted. Refresh to see the latest." };
const pdf = makePdf([["Made-up page"]]);

let a: string;
let b: string;
let mine: Awaited<ReturnType<typeof seed>>;
let files: string[];

beforeEach(async () => {
  a = newOwner();
  b = newOwner();
  mine = await seed(a);
  files = [];
  requireViewer.mockReset().mockResolvedValue({ id: a });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(files.map((id) => storage.removeObject(storage.keyFor(a, id))));
  await removeAll(a, b);
});

function input(id = randomUUID()) {
  files.push(id);
  return { id, subjectId: mine.subject, title: "Lecture", pageCount: 1, fileSize: pdf.length };
}

async function post(link: UploadLink, body: BlobPart, type = "application/pdf") {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...link.fields, "Content-Type": type })) form.append(name, value);
  form.append("file", new Blob([body], { type }));
  return (await fetch(link.url, { method: "POST", body: form })).status;
}

async function upload(body: BlobPart = pdf) {
  const item = input();
  const { link } = await startUpload(item);
  expect(await post(link!, body)).toBeLessThan(300);
  return item.id;
}

const row = async (id: string) => {
  const [rows] = await asOwner(a, (sql) => [sql`select title, ready, file_size, page_count from documents where id = ${id}`]);
  return rows?.[0];
};

test("a PDF goes up, is checked, and opens", async () => {
  const id = await upload();
  expect(await row(id)).toMatchObject({ ready: false });
  // Not before it has been checked.
  expect(await openPdf(id)).toEqual(GONE);

  expect(await finishUpload(id)).toEqual({ ok: true });
  // The answer can be lost on its way, so asking again is fine.
  expect(await finishUpload(id)).toEqual({ ok: true });
  expect(await startUpload(input(id))).toEqual({ ok: true });

  const { url } = await openPdf(id);
  const got = await fetch(url!);
  expect(got.headers.get("content-type")).toBe("application/pdf");
  expect(new Uint8Array(await got.arrayBuffer())).toEqual(pdf);
});

test("records the real size, not the claimed one", async () => {
  const item = { ...input(), fileSize: pdf.length + 500 };
  const { link } = await startUpload(item);
  await post(link!, pdf);
  await finishUpload(item.id);
  expect(await row(item.id)).toMatchObject({ ready: true, file_size: pdf.length });
});

test("the link takes only a PDF, in its own place, up to the size it was asked for", async () => {
  const { link } = await startUpload(input());
  expect(await post(link!, "text", "text/plain")).toBe(403);
  expect(await post(link!, "")).toBe(400);
  const policy = JSON.parse(Buffer.from(link!.fields.Policy!, "base64").toString()) as { conditions: unknown[]; expiration: string };
  // No more than was counted towards the total.
  expect(policy.conditions).toContainEqual(["content-length-range", 1, pdf.length]);
  expect(await post(link!, makePdf([["Made-up page"], ["One more"]]))).toBe(400);
  expect(Date.parse(policy.expiration) - Date.now()).toBeLessThanOrEqual(120_000);
  const elsewhere = { ...link!, fields: { ...link!.fields, key: storage.keyFor(a, randomUUID()) } };
  expect(await post(elsewhere, pdf)).toBe(403);
});

test("a renamed text file is removed, file and row", async () => {
  const id = await upload("only pretending");
  expect(await finishUpload(id)).toEqual({ ok: false, message: "That file isn't a PDF. Export it as a PDF, then import it." });
  expect(await row(id)).toBeUndefined();
  expect(await storage.inspectObject(storage.keyFor(a, id))).toBeNull();
});

test("an upload that never arrived can be tried again", async () => {
  const item = input();
  await startUpload(item);
  expect(await finishUpload(item.id)).toEqual({ ok: false, message: "Upload stopped. Try again." });
  const again = await startUpload({ ...item, title: "Second try", pageCount: 2, fileSize: 1 });
  expect(again.link).toBeDefined();
  // The first link still works for a while, so its size stays counted.
  expect(await row(item.id)).toMatchObject({ title: "Second try", page_count: 2, ready: false, file_size: pdf.length });
});

test("stops at 4 GB in all, and a retry doesn't count itself twice", async () => {
  const big = { ...input(), fileSize: MAX_FILE_BYTES };
  expect((await startUpload(big)).ok).toBe(true);
  // 80 more of 50 MB makes 4050 of 4096 MB.
  await asOwner(a, (sql) => [
    sql`insert into documents (id, owner, subject_id, title, file_path, page_count, file_size)
      select id, ${a}, ${mine.subject}::uuid, 'Big', ${a} || '/' || id || '.pdf', 1, ${MAX_FILE_BYTES}::int from (select gen_random_uuid() as id from generate_series(1, 80)) made`,
  ]);
  expect(await startUpload({ ...input(), fileSize: MAX_FILE_BYTES })).toEqual({
    ok: false,
    message: "You've used 3.9 of 4 GB. Delete a PDF you no longer need, then import this one.",
  });
  expect((await startUpload(big)).ok).toBe(true);
});

test("two uploads started together can't both take the last of the space", async () => {
  await asOwner(a, (sql) => [
    sql`insert into documents (id, owner, subject_id, title, file_path, page_count, file_size)
      select id, ${a}, ${mine.subject}::uuid, 'Big', ${a} || '/' || id || '.pdf', 1, ${MAX_FILE_BYTES}::int from (select gen_random_uuid() as id from generate_series(1, 80)) made`,
  ]);
  const answers = await Promise.all([1, 2, 3, 4].map(() => startUpload({ ...input(), fileSize: MAX_FILE_BYTES })));
  expect(answers.filter((answer) => answer.ok)).toHaveLength(1);
});

test("an id in capitals still means the same file", async () => {
  const id = await upload();
  expect(await finishUpload(id.toUpperCase())).toEqual({ ok: true });
  expect((await openPdf(id.toUpperCase())).url).toContain(id);
  expect(await deleteDocument(id.toUpperCase())).toEqual({ ok: true });
  expect(await storage.inspectObject(storage.keyFor(a, id))).toBeNull();
});

test("another person's ids get nothing", async () => {
  const id = await upload();
  await finishUpload(id);
  const theirs = await seed(b);
  expect(await startUpload({ ...input(), subjectId: theirs.subject })).toEqual(GONE);

  requireViewer.mockResolvedValue({ id: b });
  expect(await openPdf(id)).toEqual(GONE);
  expect(await finishUpload(id)).toEqual(GONE);
  expect(await deleteDocument(id)).toEqual({ ok: true });
  expect(await deleteSubject(mine.subject)).toEqual({ ok: true });
  await expect(startUpload({ id, subjectId: theirs.subject, title: "Taken", pageCount: 1, fileSize: 1 })).rejects.toThrow();
  expect(await row(id)).toMatchObject({ title: "Lecture", ready: true });
  expect(await storage.inspectObject(storage.keyFor(a, id))).toEqual({ size: pdf.length, isPdf: true });
});

test("says what is wrong with a bad request", async () => {
  expect((await startUpload({ ...input(), pageCount: 5001 })).fields).toEqual({ pageCount: "This PDF has more than 5,000 pages. Try splitting it." });
  expect((await startUpload({ ...input(), fileSize: MAX_FILE_BYTES + 1 })).ok).toBe(false);
  expect((await finishUpload("nonsense")).ok).toBe(false);
  expect((await openPdf("nonsense")).ok).toBe(false);
  expect((await deleteDocument("nonsense")).ok).toBe(false);
  expect((await deleteSubject("nonsense")).ok).toBe(false);
});

test("deleting takes the files and everything under them", async () => {
  const [one, two] = await Promise.all([upload(), upload()]);
  await Promise.all([finishUpload(one), finishUpload(two)]);
  const left = async () => {
    const [rows] = await asOwner(a, (sql) => [sql`select (select count(*) from subjects) + (select count(*) from documents) + (select count(*) from notes) as n`]);
    return Number((rows?.[0] as { n: string }).n);
  };

  expect(await deleteDocument(one)).toEqual({ ok: true });
  expect(await storage.inspectObject(storage.keyFor(a, one))).toBeNull();
  expect(await storage.inspectObject(storage.keyFor(a, two))).not.toBeNull();
  // A class note has no file to delete first.
  expect(await deleteDocument(mine.document)).toEqual({ ok: true });
  expect(await left()).toBe(2);

  expect(await deleteSubject(mine.subject)).toEqual({ ok: true });
  expect(await storage.inspectObject(storage.keyFor(a, two))).toBeNull();
  expect(await left()).toBe(0);
});

test("keeps the row when its file can't be deleted", async () => {
  const id = await upload();
  const FAILED = { ok: false, message: "Couldn't delete it. Try again." };
  const remove = vi.spyOn(storage, "removeObject").mockRejectedValue(new Error("storage is down"));
  expect(await deleteDocument(id)).toEqual(FAILED);
  expect(await deleteSubject(mine.subject)).toEqual(FAILED);
  expect(await row(id)).toBeDefined();
  remove.mockRestore();
});
