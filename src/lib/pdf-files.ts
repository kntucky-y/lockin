// PDF files in the browser: checked before they leave it, sent, fetched and kept.
import { openPdf } from "@/actions/uploads";
import { problemFor, type ImportProblem } from "@/lib/import-problems";
import { MAX_FILE_BYTES } from "@/lib/limits";
import { pictureOf } from "@/lib/page-pictures";
import type { UploadLink } from "@/lib/types";

export const titleFor = (fileName: string) =>
  fileName
    .replace(/\.pdf$/i, "")
    .trim()
    .slice(0, 120)
    // The cut must not leave half of a two-unit character.
    .replace(/[\uD800-\uDBFF]$/, "") || "Untitled PDF";

export async function checkPdf(file: File): Promise<{ ok: true; pageCount: number; picture: Blob | null } | { ok: false; problem: ImportProblem }> {
  // The same rule the server uses.
  const head = new TextDecoder("latin1").decode(await file.slice(0, 1024).arrayBuffer());
  if (!head.includes("%PDF-")) return { ok: false, problem: "not-pdf" };
  if (file.size > MAX_FILE_BYTES) return { ok: false, problem: "too-big" };
  // Loaded only now, since it is large and most visits import nothing.
  const { pdfjs, pdfOptions } = await import("@/lib/pdfjs");
  const task = pdfjs.getDocument({ ...pdfOptions, data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    return { ok: true, pageCount: pdf.numPages, picture: await pictureOf(pdf) };
  } catch (error) {
    return { ok: false, problem: problemFor(error as Error) };
  } finally {
    void task.destroy();
  }
}

// XMLHttpRequest, because fetch can't report how much of an upload has gone.
export function uploadPdf(file: File, link: UploadLink, onProgress: (share: number) => void): { done: Promise<void>; cancel(): void } {
  const request = new XMLHttpRequest();
  const done = new Promise<void>((resolve, reject) => {
    request.upload.onprogress = ({ loaded, total }) => onProgress(loaded / total);
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error(`Storage answered ${request.status}`)));
    request.onerror = request.onabort = () => reject(new Error("The upload stopped"));
    const form = new FormData();
    for (const [name, value] of Object.entries(link.fields)) form.append(name, value);
    // Storage ignores any field after the file.
    form.append("file", file);
    request.open("POST", link.url);
    request.send(form);
  });
  return { done, cancel: () => request.abort() };
}

const cacheName = (userId: string) => `lockin-pdfs-${userId}`;
const cacheKey = (documentId: string) => `/pdfs/${documentId}`;
const pictureKey = (documentId: string) => `${cacheKey(documentId)}/picture`;

// A browser with a full or blocked cache only loses the speed.
async function withCache<T>(work: () => Promise<T>): Promise<T | undefined> {
  try {
    return await work();
  } catch {
    return undefined;
  }
}

export const keepPdf = (documentId: string, userId: string, file: Blob) =>
  withCache(async () => (await caches.open(cacheName(userId))).put(cacheKey(documentId), new Response(file)));

export const forgetPdf = (documentId: string, userId: string) =>
  withCache(async () => {
    const cache = await caches.open(cacheName(userId));
    await Promise.all([cacheKey(documentId), pictureKey(documentId)].map((key) => cache.delete(key)));
  });

// Goes up each time everything is forgotten, so a download still on its way then isn't kept after all.
let forgotten = 0;

/** Everyone's, since a browser shows one person at a time and the others have left. */
export const forgetPdfs = () =>
  withCache(async () => {
    forgotten++;
    const names = (await caches.keys()).filter((name) => name.startsWith(cacheName("")));
    await Promise.all(names.map((name) => caches.delete(name)));
  });

/** The page where reading stopped, for the Library to show. Kept only in this browser. */
export async function keepPicture(documentId: string, userId: string, page: number, picture: Promise<Blob | null>): Promise<void> {
  const before = forgotten;
  await withCache(async () => {
    const file = await picture;
    if (!file || forgotten !== before) return;
    await (await caches.open(cacheName(userId))).put(pictureKey(documentId), new Response(file, { headers: { "x-page": String(page) } }));
  });
}

export async function loadPicture(documentId: string, userId: string): Promise<{ page: number; file: Blob } | null> {
  const found = await withCache(async () => {
    const kept = await (await caches.open(cacheName(userId))).match(pictureKey(documentId));
    return kept && { page: Number(kept.headers.get("x-page")), file: await kept.blob() };
  });
  return found ?? null;
}

export async function loadPdf(documentId: string, userId: string, onProgress: (share: number) => void): Promise<Blob> {
  const kept = await withCache(async () => (await (await caches.open(cacheName(userId))).match(cacheKey(documentId)))?.blob());
  if (kept) return kept;

  const before = forgotten;
  const { url, message } = await openPdf(documentId);
  if (!url) throw new Error(message);
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Storage answered ${response.status}`);
  const total = Number(response.headers.get("content-length"));
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  for (const reader = response.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    if (total) onProgress(loaded / total);
  }
  const file = new Blob(parts, { type: "application/pdf" });
  if (forgotten === before) await keepPdf(documentId, userId, file);
  return file;
}
