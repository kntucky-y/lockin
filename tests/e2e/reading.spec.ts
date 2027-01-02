import { expect, test, type Page } from "@playwright/test";
import { isStorage, marks, openPdf, picture, reader, strip } from "./pdf";
import { sql } from "./queue";

const gotIt = (page: Page, number: number) => page.getByRole("button", { name: `Got it, page ${number}`, exact: true });
const lookAgain = (page: Page, number: number) => page.getByRole("button", { name: `Look again, page ${number}`, exact: true });
// How far the page's top is from the reader's.
const offset = (page: Page, number: number) =>
  page.evaluate((number) => {
    const sheet = document.querySelector(`[data-page="${number}"]`);
    if (!sheet) return null;
    return Math.round(sheet.getBoundingClientRect().top - sheet.closest("[role=region]")!.getBoundingClientRect().top);
  }, number);

test("G and L mark the page and move on, without a mouse", async ({ page }) => {
  const { userId } = await openPdf(page, "marker", 24, { lastPage: 7 });
  await expect(page).toHaveTitle(/CPU scheduling/);
  await expect(reader(page)).toBeFocused();
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 7, not marked");
  await expect.poll(() => offset(page, 7)).toBe(16);

  for (const key of ["g", "g", "l", "G"]) await page.keyboard.press(key);
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 11, not marked");
  await expect.poll(() => offset(page, 11)).toBe(16);
  await expect(page.getByText("3 got it")).toBeVisible();
  await expect.poll(() => marks(userId)).toEqual(["7 got_it", "8 got_it", "9 look_again", "10 got_it"]);

  // The browser's own shortcuts stay its own.
  await page.keyboard.press("Control+g");
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 11, not marked");
  // The reader scrolls with the usual keys.
  await page.keyboard.press("End");
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 24, not marked");
  await page.keyboard.press("g");
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 24, got it");
});

test("a g in a note is only a letter, and Esc goes back to the PDF", async ({ page }) => {
  const { userId } = await openPdf(page, "typist", 5);
  const field = page.getByLabel("New keyword");
  await field.click();
  await page.keyboard.type("gl");
  await expect(field).toHaveValue("gl");
  await page.keyboard.press("Escape");
  await expect(reader(page)).toBeFocused();
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 1, not marked");
  expect(await marks(userId)).toEqual([]);
  await page.keyboard.press("g");
  await expect.poll(() => marks(userId)).toEqual(["1 got_it"]);
});

test("the buttons after a page mark it, and clear it", async ({ page }) => {
  const { userId } = await openPdf(page, "toggler", 5);
  await gotIt(page, 1).click();
  await expect(gotIt(page, 1)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => marks(userId)).toEqual(["1 got_it"]);
  await lookAgain(page, 1).click();
  await expect(gotIt(page, 1)).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => marks(userId)).toEqual(["1 look_again"]);
  await lookAgain(page, 1).click();
  await expect(lookAgain(page, 1)).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => marks(userId)).toEqual([]);
  // From the reader, Tab reaches the buttons of the page being read, then leaves the PDF.
  // Clicking them may have scrolled on far enough for page 2 to be that one.
  await strip(page).fill("1");
  await reader(page).focus();
  for (const button of [lookAgain(page, 1), gotIt(page, 1)]) {
    await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Lock in" })).toBeFocused();
});

test("the strip goes to any page", async ({ page }) => {
  await openPdf(page, "strip", 24);
  const box = (await strip(page).boundingBox())!;
  const middle = box.y + box.height / 2;
  const at = (number: number) => box.x + (box.width * (number - 0.5)) / 24;
  for (const number of [12, 2, 23]) {
    await page.mouse.click(at(number), middle);
    await expect(strip(page)).toHaveAttribute("aria-valuetext", `Page ${number}, not marked`);
    await expect.poll(() => offset(page, number)).toBe(16);
  }
  await page.mouse.move(at(5), middle);
  await page.mouse.down();
  await page.mouse.move(at(24), middle, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText("Page 24 of 24")).toBeVisible();
  await expect.poll(() => offset(page, 24)).toBe(16);
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("Page 23 of 24")).toBeVisible();
});

test("opens where the reader left off, and doesn't download twice", async ({ page }) => {
  const { documentId, requests } = await openPdf(page, "lastpage", 24);
  await strip(page).fill("15");
  await expect(page.getByText("Page 15 of 24")).toBeVisible();
  const last = async () => (await sql()`select last_page from documents where id = ${documentId}`)[0]!.last_page;
  await expect.poll(last).toBe(15);
  await page.reload();
  await expect(page.getByText("Page 15 of 24")).toBeVisible();
  await expect.poll(() => offset(page, 15)).toBe(16);
  expect(requests.count).toBe(1);

  // Leaving at once still saves it.
  await strip(page).fill("3");
  await page.getByRole("link", { name: "Library" }).click();
  await expect.poll(last).toBe(3);
});

test("opening a document counts as reading it, even without moving", async ({ page }) => {
  const { documentId } = await openPdf(page, "opener", 3);
  await expect.poll(async () => (await sql()`select read_at from documents where id = ${documentId}`)[0]!.read_at).not.toBeNull();
});

test("keeps a picture of the page where reading stopped", async ({ page }) => {
  const { documentId } = await openPdf(page, "pictured", 24);
  const kept = async () => (await picture(page, documentId))?.page;
  await expect.poll(kept).toBe(1);
  await strip(page).fill("3");
  await expect.poll(kept).toBe(3);
  // Leaving at once still takes it, from the page as it goes.
  await strip(page).fill("15");
  await expect(page.locator('[data-page="15"] canvas')).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  await expect.poll(kept).toBe(15);
  expect((await picture(page, documentId))?.width).toBe(400);
});

test("signing out leaves no picture, even from a page just opened", async ({ page }) => {
  await openPdf(page, "nopicture", 3);
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/sign-in/);
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
});

test("a long PDF draws only the pages near the reader", async ({ page }) => {
  await openPdf(page, "longpdf", 300);
  const drawn = () => page.locator("canvas").count();
  expect(await drawn()).toBeLessThanOrEqual(12);
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect.poll(drawn).toBeGreaterThan(2);
  await strip(page).fill("200");
  await expect(page.locator('[data-page="200"] canvas')).toBeVisible();
  expect(await drawn()).toBeLessThanOrEqual(12);
  await page.mouse.move(300, 500);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 900);
  await expect.poll(async () => Number(await strip(page).inputValue())).toBeGreaterThan(205);
  expect(await drawn()).toBeLessThanOrEqual(12);
});

test("zooming keeps the same place in view", async ({ page }) => {
  await openPdf(page, "zoomer", 24, { lastPage: 9 });
  await expect.poll(() => offset(page, 9)).toBe(16);
  const width = () => page.locator('[data-page="9"]').evaluate((sheet) => Math.round(sheet.getBoundingClientRect().width));
  const fitted = await width();
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeDisabled();
  expect(Math.abs((await width()) - fitted * 3)).toBeLessThanOrEqual(3);
  // Browsers scroll by whole pixels, so five zooms may be a pixel or two out.
  await expect.poll(async () => Math.abs((await offset(page, 9))! - 16)).toBeLessThanOrEqual(2);
  // The buttons stay beside the page, however wide it is.
  await expect(gotIt(page, 8)).toBeAttached();
  await page.getByRole("button", { name: "Fit to width, now 300%" }).click();
  expect(await width()).toBe(fitted);
  await expect(page.getByText("Page 9 of 24")).toBeVisible();
});

test("says when a PDF is a scan", async ({ page }) => {
  await openPdf(page, "scanned", [[], [], []]);
  await expect(page.getByText("This PDF is a scan, so its text can't be selected. You can still mark pages, box a part of a page and add keywords.")).toBeVisible();
});

test("a PDF that won't load can be tried again, and the notes still work", async ({ page }) => {
  // The test's own answer for storage comes later, so this one is asked first.
  const { userId } = await openPdf(page, "nofile", 3);
  await page.evaluate(async () => Promise.all((await caches.keys()).map((name) => caches.delete(name))));
  await page.route(isStorage, (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "This PDF couldn't be opened. Check your connection, then try again." })).toBeVisible();
  await page.getByLabel("New keyword").fill("starvation");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await sql()`select term from notes where owner = ${userId}`).map((row) => row.term)).toEqual(["starvation"]);
  await page.unroute(isStorage, undefined);
  await page.route(isStorage, (route) => route.fulfill({ status: 200, body: "not a pdf", headers: { "access-control-allow-origin": "*" } }));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("a phone shows one side at a time, and keeps its place", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPdf(page, "phonepdf", 24, { lastPage: 6 });
  await expect.poll(() => offset(page, 6)).toBe(16);
  await expect(page.getByLabel("New keyword")).toBeHidden();
  const views = page.getByRole("navigation", { name: "Study views" });
  await views.getByRole("button", { name: "Notes" }).click();
  await expect(page.getByLabel("New keyword")).toBeVisible();
  await expect(strip(page)).toBeHidden();
  await views.getByRole("button", { name: "PDF" }).click();
  await expect.poll(() => offset(page, 6)).toBe(16);
  // Esc goes back to the PDF, which can take the focus while it is still fading in.
  await views.getByRole("button", { name: "Notes" }).click();
  await page.getByLabel("New keyword").focus();
  await page.keyboard.press("Escape");
  await expect(reader(page)).toBeFocused();
  await expect(page.getByLabel("New keyword")).toBeHidden();
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight);
  expect(sideways).toBe(false);
});

test("the browser's Back returns to the page and its marks", async ({ page }) => {
  await openPdf(page, "backpdf", 24);
  await strip(page).fill("10");
  await reader(page).focus();
  await page.keyboard.press("g");
  await expect(page.getByText("Page 11 of 24")).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.getByRole("list", { name: "Documents" }).getByText("23 pages left")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Page 11 of 24")).toBeVisible();
  await expect(page.getByText("1 got it")).toBeVisible();
});
