import { expect, test, type Page, type Route } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { isStorage, openPdf } from "./pdf";
import { setup, sql } from "./queue";

const open = (page: Page) => page.getByRole("link", { name: "Study sheet" });
const print = (page: Page) => page.getByRole("button", { name: "Print or save as PDF" });
const lines = [["Process states", "Ready, running, waiting."], ["Round robin"], ["Starvation"]];

async function addNotes(userId: string, documentId: string, ...notes: [term: string, meaning: string, page: number | null, boxed?: boolean][]) {
  for (const [index, [term, meaning, page, boxed = false]] of notes.entries()) {
    const rects = page && JSON.stringify([{ x: 0.1, y: 0.06, w: 0.5, h: 0.1 }]);
    await sql()`
      insert into notes (id, owner, document_id, term, meaning, color, page, rects, boxed, created_at)
      values (gen_random_uuid(), ${userId}, ${documentId}, ${term}, ${meaning}, 'blue', ${page}, ${rects}::jsonb, ${boxed}, now() + ${index} * interval '1 second')`;
  }
}

/** The share of a picture, or of the screen, that is dark ink, and whether its edges are white. */
const ink = (page: Page, source: string) =>
  page.evaluate(async (source) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = new OffscreenCanvas(image.naturalWidth, image.naturalHeight);
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    const white = (x: number, y: number) => [0, 1, 2].every((channel) => data[(y * width + x) * 4 + channel]! > 250);
    let dark = 0;
    for (let at = 0; at < data.length; at += 4) if (data[at]! < 90) dark++;
    return { dark: dark / (width * height), edges: [[1, 1], [width - 2, 1], [1, height - 2], [width - 2, height - 2]].every(([x, y]) => white(x!, y!)) };
  }, source);

test("puts a document's notes on one sheet, with its diagrams", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "sheeter", lines);
  await addNotes(userId, documentId, ["Round robin", "Everyone gets a turn.", 2], ["Diagram, page 1", "How a process moves.", 1, true], ["Quantum", "", 2], ["dispatcher", "Hands over the CPU.", null]);
  await sql()`insert into page_summaries values (${userId}, ${documentId}, 1, 'A process is in one of three states.')`;
  await page.reload();
  await open(page).click();
  await expect(page).toHaveURL(`/d/${documentId}/sheet`);
  await expect(page).toHaveTitle(/^CPU scheduling study sheet/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("CPU scheduling");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Page 1", "Page 2", "Class keywords"]);
  const part = (name: string) => page.getByRole("region", { name, exact: true });
  await expect(part("Page 1")).toContainText("A process is in one of three states.");
  await expect(part("Page 1")).toContainText("How a process moves.");
  await expect(part("Page 2")).toContainText("Everyone gets a turn.");
  await expect(part("Page 2").getByRole("listitem").filter({ hasText: "Quantum" })).toContainText("Not explained yet");
  await expect(part("Class keywords")).toContainText("Hands over the CPU.");

  const picture = part("Page 1").getByRole("img", { name: "Diagram, page 1" });
  await expect(picture).toBeVisible();
  // The words inside the box are in it.
  expect((await ink(page, (await picture.getAttribute("src"))!)).dark).toBeGreaterThan(0.005);
  await page.evaluate(() => void (window.print = () => void (document.title = "printing")));
  await print(page).click();
  await expect(page).toHaveTitle("printing");

  await page.getByRole("link", { name: "Back to notes" }).click();
  await expect(page.getByLabel("Meaning of Quantum")).toBeVisible();
});

test("prints black on white from the dark theme, with nothing else on the page", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "printer", lines);
  await addNotes(userId, documentId, ["Round robin", "Everyone gets a turn.", 2], ["Diagram, page 1", "How a process moves.", 1, true]);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(`/d/${documentId}/sheet`);
  await expect(print(page)).toBeEnabled();
  await expect(page.locator("html")).toHaveClass(/dark/);

  const file = await page.pdf({ printBackground: true });
  const pdf = await getDocument({ data: new Uint8Array(file) }).promise;
  const words = (await (await pdf.getPage(1)).getTextContent()).items.map((item) => ("str" in item ? item.str : "")).join(" ");
  expect(words).toContain("Everyone gets a turn.");
  for (const extra of ["Library", "Back to notes", "Print or save", "Saved"]) expect(words).not.toContain(extra);
  expect(pdf.numPages).toBe(1);

  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  const { dark, edges } = await ink(page, `data:image/png;base64,${(await page.screenshot()).toString("base64")}`);
  expect(edges).toBe(true);
  expect(dark).toBeLessThan(0.1);
});

test("has the words still being saved, and the rest when a picture can't be made", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "sheetlate", lines);
  await addNotes(userId, documentId, ["Round robin", "", 2], ["Diagram, page 1", "How a process moves.", 1, true]);
  await page.reload();
  const held: Route[] = [];
  await page.route("**/api/changes", (route) => void held.push(route));
  await page.getByLabel("Meaning of Round robin").fill("Everyone gets a turn.");
  await page.evaluate(async () => Promise.all((await caches.keys()).map((name) => caches.delete(name))));
  await page.route(isStorage, (route) => route.abort());
  await open(page).click();
  await expect(page.getByText("Everyone gets a turn.")).toBeVisible();
  await expect(page.getByText("How a process moves.")).toBeVisible();
  await expect(print(page)).toBeEnabled();
  await expect(page.locator("main img")).toHaveCount(0);

  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.unroute("**/api/changes");
  for (const route of held) await route.continue();
  await expect.poll(async () => (await sql()`select meaning from notes where owner = ${userId} and term = 'Round robin'`)[0]!.meaning).toBe("Everyone gets a turn.");
  await page.waitForTimeout(500);
  await expect(page.getByText("Everyone gets a turn.")).toBeVisible();
});

test("says what to do with nothing written, and nothing about someone else's", async ({ page }) => {
  const { documentId } = await setup(page, "sheetempty");
  await page.goto(`/d/${documentId}/sheet`);
  await expect(page.getByText("Nothing to print yet.")).toBeVisible();
  await expect(print(page)).toHaveCount(0);
  const [other] = await sql()`select id from documents where id <> ${documentId} limit 1`;
  for (const id of [other?.id ?? "not-an-id", "not-an-id"]) {
    await page.goto(`/d/${id}/sheet`);
    await expect(page.getByRole("heading", { name: "This document was deleted." })).toBeVisible();
  }
});
