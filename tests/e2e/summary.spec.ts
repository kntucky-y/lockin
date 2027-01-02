import { expect, test, type Page } from "@playwright/test";
import { openPdf, reader, strip } from "./pdf";
import { sql } from "./queue";

const field = (page: Page, number: number) => page.getByRole("textbox", { name: `Page ${number} in your own words`, exact: true });
const stored = async (userId: string) =>
  (await sql()`select page, body from page_summaries where owner = ${userId} order by page`).map((row) => `${row.page} ${row.body}`);

test("keeps what each page says in someone's own words", async ({ page }) => {
  const { userId } = await openPdf(page, "summer", 5);
  await field(page, 1).fill("Short jobs go first.");
  await expect.poll(() => stored(userId)).toEqual(["1 Short jobs go first."]);

  // It follows the page being read.
  await strip(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(field(page, 2)).toHaveValue("");
  await field(page, 2).fill("Long jobs wait.");
  await field(page, 2).press("Escape");
  await expect(reader(page)).toBeFocused();
  await expect.poll(() => stored(userId)).toEqual(["1 Short jobs go first.", "2 Long jobs wait."]);

  await expect.poll(async () => (await sql()`select last_page from documents where owner = ${userId}`)[0]!.last_page).toBe(2);
  await page.reload();
  await expect(field(page, 2)).toHaveValue("Long jobs wait.");
  await field(page, 2).fill("");
  await expect.poll(() => stored(userId)).toEqual(["1 Short jobs go first."]);

  // 500 characters is where the database stops.
  await field(page, 2).fill("s".repeat(600));
  await expect(field(page, 2)).toHaveValue("s".repeat(500));
});

test("keeps the words on the page they were started on, wherever the PDF goes", async ({ page }) => {
  const { userId } = await openPdf(page, "wanderer", 5);
  await field(page, 1).click();
  await page.keyboard.type("Started here");
  await reader(page).hover();
  for (let turn = 0; turn < 20 && !(await strip(page).getAttribute("aria-valuetext"))?.startsWith("Page 3"); turn++) await page.mouse.wheel(0, 250);
  await expect(strip(page)).toHaveAttribute("aria-valuetext", /^Page 3/);
  await expect(field(page, 1)).toBeFocused();
  // What the browser sends when another window comes to the front. The cursor is still in the field.
  await field(page, 1).evaluate((element) => void element.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
  await page.keyboard.type(", finished here");
  await expect(field(page, 1)).toBeFocused();
  await expect(field(page, 1)).toHaveValue("Started here, finished here");

  await field(page, 1).press("Tab");
  await expect(field(page, 3)).toHaveValue("");
  await expect.poll(() => stored(userId)).toEqual(["1 Started here, finished here"]);
});

test("finds a summary and opens its page", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "sumseeker", 24);
  await sql()`insert into page_summaries (owner, document_id, page, body) values (${userId}, ${documentId}, 15, 'The convoy effect.')`;
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await page.getByRole("searchbox", { name: "Search your notes" }).fill("CONVOY");
    const result = page.getByRole("list", { name: "Notes found" }).getByRole("link");
    await expect(result).toContainText("Page 15");
    await expect(result).toContainText("The convoy effect.");
    await result.click();
    await expect(field(page, 15)).toBeFocused();
    await expect(field(page, 15)).toHaveValue("The convoy effect.");
    await expect(page).toHaveURL(new RegExp(`/d/${documentId}$`));
    if (width === 375) await page.getByRole("button", { name: "PDF", exact: true }).click();
    await expect(strip(page)).toHaveAttribute("aria-valuetext", /^Page 15/);
    await expect(page.locator('[data-page="15"]')).toBeInViewport();
  }
});

test("lets a summary that couldn't be saved be copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openPdf(page, "sumfail", 2);
  await page.route("**/api/changes", (route) => route.fulfill({ status: 409 }));
  await field(page, 1).fill("Words worth keeping.");
  await page.getByRole("button", { name: "Copy text" }).click();
  await expect(page.getByText("Text copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Page 1\nWords worth keeping.");
});
