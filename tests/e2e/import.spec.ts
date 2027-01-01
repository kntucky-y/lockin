import { expect, test, type Page, type Route } from "@playwright/test";
import { makePdf } from "../fixtures/make-pdf";
import { signInAs } from "./helpers";
import type { Name } from "./names";
import { picture } from "./pdf";
import { sql } from "./queue";

const storage = (url: URL) => url.origin === new URL(process.env.STORAGE_ENDPOINT ?? "").origin;
const pdf = (name = "CPU scheduling.pdf") => ({ name, mimeType: "application/pdf", buffer: Buffer.from(makePdf([["One"], ["Two"], ["Three"]])) });
const STOPPED = "Upload stopped. Try again.";

const dialog = (page: Page) => page.locator("dialog[open]");
const rows = (page: Page) => page.getByRole("list", { name: "Documents" }).getByRole("listitem");

// Two empty subjects, looking at the first.
async function setup(page: Page, name: Name) {
  const { userId } = await signInAs(page, name);
  await sql()`insert into subjects (owner, name, hue, strength, created_at) values (${userId}, 'First', 247, 30, now() - interval '1 hour'), (${userId}, 'Second', 12, 30, now())`;
  await page.goto("/");
  return userId;
}

const documents = (userId: string) => sql()`select id, title, ready from documents where owner = ${userId}`;

async function choose(page: Page, file = pdf()) {
  await page.getByRole("button", { name: "Import PDF" }).click();
  await dialog(page).locator("input[type=file]").setInputFiles(file);
}

const drag = (page: Page, type: "dragover" | "drop", files: string[]) =>
  page.evaluate(
    ([type, files, bytes]) => {
      const dataTransfer = new DataTransfer();
      for (const name of files) dataTransfer.items.add(new File([new Uint8Array(bytes)], name, { type: "application/pdf" }));
      return document.querySelector("header")!.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
    },
    [type, files, [...pdf().buffer]] as const,
  );

// Holds the upload back until the test decides.
async function holdUpload(page: Page) {
  const held: Route[] = [];
  await page.route(storage, (route) => (route.request().method() === "POST" ? void held.push(route) : route.fallback()));
  return async () => {
    await expect.poll(() => held.length).toBeGreaterThan(0);
    return held.shift()!;
  };
}

test("a PDF goes from the empty subject to its own page", async ({ page }) => {
  const userId = await setup(page, "importer");
  const downloads: string[] = [];
  page.on("request", (request) => storage(new URL(request.url())) && request.method() === "GET" && downloads.push("GET"));
  const next = await holdUpload(page);

  // An empty subject offers the drop area itself, once the page listens.
  await expect.poll(() => drag(page, "dragover", ["a.pdf"])).toBe(false);
  await page.getByLabel("Drop a PDF here").first().setInputFiles(pdf());
  await expect(page.getByRole("progressbar", { name: "Uploading CPU scheduling" })).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await (await next()).continue();

  await expect(page).toHaveURL(/\/d\//);
  await expect(page.getByRole("heading", { level: 1, name: "CPU scheduling" })).toBeVisible();
  // What was just sent isn't fetched back.
  expect(downloads).toEqual([]);
  expect(await documents(userId)).toMatchObject([{ title: "CPU scheduling", ready: true }]);

  await page.getByRole("link", { name: "Library" }).click();
  await expect(rows(page)).toContainText("PDF, 0 of 3 pages");
});

test("says why a file can't be imported, and takes another", async ({ page }) => {
  await setup(page, "nottext");
  await choose(page, { name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("just text") });
  await expect(dialog(page).getByRole("alert")).toHaveText("That file isn't a PDF. Export it as a PDF, then import it.");
  await dialog(page).locator("input[type=file]").setInputFiles({ ...pdf(), buffer: Buffer.from("%PDF-1.4 nothing") });
  await expect(dialog(page).getByRole("alert")).toHaveText("This PDF couldn't be opened. Try downloading it again.");
  await dialog(page).locator("input[type=file]").setInputFiles(pdf());
  await expect(page).toHaveURL(/\/d\//);
});

test("an upload that stops can be tried again, now or after a reload", async ({ page }) => {
  const userId = await setup(page, "stopper");
  const next = await holdUpload(page);
  await choose(page);
  await (await next()).abort();
  await expect(rows(page)).toContainText(STOPPED);

  // This tab still has the file.
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await (await next()).abort();
  await expect(rows(page)).toContainText(STOPPED);

  // After a reload it has to be chosen again, for the same row.
  await page.reload();
  await expect(rows(page)).toContainText(STOPPED);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(dialog(page).getByRole("heading")).toHaveText("Import CPU scheduling again");
  await dialog(page).locator("input[type=file]").setInputFiles(pdf("Another name.pdf"));
  await (await next()).continue();
  await expect(page).toHaveURL(/\/d\//);
  expect(await documents(userId)).toMatchObject([{ title: "CPU scheduling", ready: true }]);
});

test("cancelling or deleting an upload leaves nothing behind", async ({ page }) => {
  const userId = await setup(page, "canceller");
  const next = await holdUpload(page);
  await choose(page);
  await next();
  await page.getByRole("button", { name: "Cancel: CPU scheduling" }).click();
  await expect(rows(page)).toHaveCount(0);
  expect(await documents(userId)).toEqual([]);

  await choose(page);
  await (await next()).abort();
  await page.getByRole("button", { name: "Delete: CPU scheduling" }).click();
  await expect(rows(page)).toHaveCount(0);
  expect(await documents(userId)).toEqual([]);
  await expect(page).not.toHaveURL(/\/d\//);
});

test("a PDF can be dropped anywhere on the Library", async ({ page }) => {
  await setup(page, "dropper");
  // False means the browser won't leave the app to show the file.
  await expect.poll(() => drag(page, "dragover", ["a.pdf"])).toBe(false);
  await expect(page.getByText("Drop to import into First")).toBeVisible();
  // A drag that leaves takes the message with it.
  await expect(page.getByText("Drop to import into First")).toHaveCount(0);

  await drag(page, "drop", ["a.pdf", "b.pdf"]);
  await expect(dialog(page).getByRole("alert")).toHaveText("Import one PDF at a time.");
  await drag(page, "drop", ["Dropped.pdf"]);
  await expect(page.getByRole("heading", { level: 1, name: "Dropped" })).toBeVisible();
  await expect(page).toHaveURL(/\/d\//);
});

test("an upload carries on while another subject is open, and doesn't pull the person away", async ({ page }) => {
  const userId = await setup(page, "elsewhere");
  const next = await holdUpload(page);
  await choose(page);
  await expect(page.getByRole("progressbar")).toBeVisible();
  await page.getByRole("link", { name: "Second" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Second" })).toBeVisible();
  await (await next()).continue();
  await expect.poll(async () => (await documents(userId))[0]?.ready).toBe(true);
  // Its first page is there to show before it was ever opened.
  const [doc] = await documents(userId);
  await expect.poll(() => picture(page, doc!.id)).toEqual({ page: 1, width: 400 });
  await page.getByRole("link", { name: "First" }).click();
  await expect(rows(page)).toContainText("PDF, 0 of 3 pages");
  expect(page.url()).toContain("?s=");
});

test("deleting asks first, and names what goes", async ({ page }) => {
  const userId = await setup(page, "deleter");
  await choose(page);
  await expect(page).toHaveURL(/\/d\//);
  const [doc] = await documents(userId);
  await sql()`insert into notes (id, owner, document_id, term, color) values (gen_random_uuid(), ${userId}, ${doc!.id}, 'made-up', 'yellow')`;
  await page.goto("/");

  const ask = async (menu: string, item: string) => {
    await page.getByRole("button", { name: `Options for ${menu}` }).click();
    await page.getByRole("menuitem", { name: item }).click();
  };
  await ask("CPU scheduling", "Delete");
  await expect(dialog(page).getByRole("heading")).toHaveText("Delete CPU scheduling, with 1 note?");
  await expect(dialog(page).getByRole("button", { name: "Cancel" })).toBeVisible();
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(rows(page)).toHaveCount(1);

  await ask("First", "Delete subject");
  await expect(dialog(page).getByRole("heading")).toHaveText("Delete First, with 1 document and 1 note?");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(dialog(page)).toHaveCount(0);

  await ask("CPU scheduling", "Delete");
  await dialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Import PDF" })).toBeFocused();
  expect(await documents(userId)).toEqual([]);

  await ask("First", "Delete subject");
  await expect(dialog(page).getByRole("heading")).toHaveText("Delete First?");
  await dialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Second" })).toBeVisible();
  await expect(page.getByRole("link", { name: "First" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Second" })).toBeFocused();
});

test("signing out removes the PDFs kept in this browser", async ({ page }) => {
  const userId = await setup(page, "cacheout");
  await choose(page);
  await expect(page).toHaveURL(/\/d\//);
  const kept = () => page.evaluate(() => caches.keys());
  expect(await kept()).toEqual([`lockin-pdfs-${userId}`]);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/sign-in/);
  expect(await kept()).toEqual([]);

  // Nor do any left by someone who was signed out some other way.
  await page.evaluate(() => caches.open("lockin-pdfs-someone"));
  await page.reload();
  await expect.poll(kept).toEqual([]);
});
