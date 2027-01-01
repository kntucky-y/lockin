import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { makePdf } from "../fixtures/make-pdf";
import { signInAs } from "./helpers";
import type { Name } from "./names";
import { sql } from "./queue";

export const isStorage = (url: URL) => url.origin === new URL(process.env.STORAGE_ENDPOINT ?? "").origin;

/** A signed-in person reading a made-up PDF. The file comes from here, not from storage, and each request for it is counted. */
export async function openPdf(page: Page, name: Name, pages: number | string[][], { lastPage = 1, wait = true, tour = false } = {}) {
  const lines = typeof pages === "number" ? Array.from({ length: pages }, (_, i) => [`Made-up page ${i + 1}`]) : pages;
  const { userId } = await signInAs(page, name, { tour });
  const db = sql();
  const documentId = randomUUID();
  const [subject] = await db`insert into subjects (owner, name, hue, strength) values (${userId}, 'First', 247, 30) returning id`;
  await db`
    insert into documents (id, owner, subject_id, title, file_path, page_count, file_size, last_page)
    values (${documentId}, ${userId}, ${subject!.id}, 'CPU scheduling', ${`${userId}/${documentId}.pdf`}, ${lines.length}, 1000, ${lastPage})`;
  const requests = { count: 0 };
  const body = Buffer.from(makePdf(lines));
  await page.route(isStorage, (route) => {
    requests.count++;
    return route.fulfill({ body, contentType: "application/pdf", headers: { "access-control-allow-origin": "*" } });
  });
  // A test that wants the dictionary answers for it. None asks the real one.
  await page.route("**/api/define", (route) => route.fulfill({ status: 404 }));
  await page.goto(`/d/${documentId}`);
  if (wait) await expect(page.locator("canvas").first()).toBeVisible();
  return { userId, documentId, requests };
}

/** The page the browser has a picture of, and how wide it is. */
export const picture = (page: Page, documentId: string) =>
  page.evaluate(async (key) => {
    for (const name of await caches.keys()) {
      const kept = await (await caches.open(name)).match(key);
      if (kept) return { page: Number(kept.headers.get("x-page")), width: (await createImageBitmap(await kept.blob())).width };
    }
    return null;
  }, `/pdfs/${documentId}/picture`);
export const reader = (page: Page) => page.getByRole("region", { name: "PDF pages" });
export const strip = (page: Page) => page.getByRole("slider", { name: "Go to page" });
export const marks = async (userId: string) =>
  (await sql()`select page, state from page_marks where owner = ${userId} order by page`).map((row) => `${row.page} ${row.state}`);
