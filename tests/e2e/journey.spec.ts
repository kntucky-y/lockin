import { expect, test, type Locator, type Page } from "@playwright/test";
import { makePdf } from "../fixtures/make-pdf";
import { signInAs } from "./helpers";
import { isStorage, marks, reader, strip } from "./pdf";
import { sql } from "./queue";

const pdf = { name: "CPU scheduling.pdf", mimeType: "application/pdf", buffer: Buffer.from(makePdf([["One"], ["Two"], ["Three"], ["Four"], ["Five"]])) };

async function tabTo(page: Page, target: Locator, key = "Tab") {
  await expect(target).toBeVisible();
  for (let presses = 0; presses < 30; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

test("the whole journey works by keyboard alone, and is there after a reload", async ({ page }) => {
  const { userId } = await signInAs(page, "journey");
  // Nothing here may use the mouse.
  await page.addInitScript(() => addEventListener("pointerdown", () => (document.title = "A pointer was used"), true));
  await page.goto("/");

  await tabTo(page, page.getByRole("button", { name: "New subject" }));
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Operating systems");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Operating systems" })).toBeVisible();

  await tabTo(page, page.getByRole("button", { name: "Import PDF" }));
  await page.keyboard.press("Enter");
  const chooser = page.waitForEvent("filechooser");
  await tabTo(page, page.locator("dialog[open] input[type=file]"));
  await page.keyboard.press("Enter");
  await (await chooser).setFiles(pdf);
  await expect(page).toHaveURL(/\/d\//);

  await expect(reader(page)).toBeFocused();
  for (const key of ["g", "l", "g"]) await page.keyboard.press(key);
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 4, not marked");

  await tabTo(page, page.getByLabel("New keyword"));
  await page.keyboard.type("Starvation");
  await page.keyboard.press("Enter");
  const meaning = page.getByLabel("Meaning of Starvation");
  await tabTo(page, meaning, "Shift+Tab");
  await page.keyboard.type("A long job never gets its turn.");
  await page.keyboard.press("Escape");
  await expect(reader(page)).toBeFocused();
  await expect(page.getByRole("banner").getByText("Saved", { exact: true })).toBeVisible();
  await expect.poll(() => marks(userId)).toEqual(["1 got_it", "2 look_again", "3 got_it"]);
  await expect.poll(async () => (await sql()`select last_page from documents where owner = ${userId}`)[0]!.last_page).toBe(4);

  await page.reload();
  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(meaning).toHaveValue("A long job never gets its turn.");
  await expect(page.getByText("Page 4 of 5")).toBeVisible();
  await expect(page.getByText("2 got it")).toBeVisible();
  await expect(page).toHaveTitle(/CPU scheduling/);
});

test("closing the tab during an upload leaves a row to try again or delete", async ({ page, context }) => {
  const { userId } = await signInAs(page, "closedtab");
  await sql()`insert into subjects (owner, name, hue, strength) values (${userId}, 'First', 247, 30)`;
  const documents = async () => (await sql()`select ready from documents where owner = ${userId}`).map((row) => row.ready);
  async function closeMidway(tab: Page) {
    await tab.goto("/");
    await tab.route(isStorage, () => {});
    await tab.getByRole("button", { name: "Import PDF" }).click();
    await tab.locator("dialog[open] input[type=file]").setInputFiles(pdf);
    await expect(tab.getByRole("progressbar")).toBeVisible();
    await tab.close();
  }

  await closeMidway(page);
  const next = await context.newPage();
  await next.goto("/");
  const row = next.getByRole("list", { name: "Documents" }).getByRole("listitem");
  await expect(row).toContainText("Upload stopped. Try again.");
  await next.getByRole("button", { name: "Try again" }).click();
  await next.locator("dialog[open] input[type=file]").setInputFiles(pdf);
  await expect(next).toHaveURL(/\/d\//);
  expect(await documents()).toEqual([true]);

  await closeMidway(await context.newPage());
  await next.goto("/");
  await next.getByRole("button", { name: "Delete: CPU scheduling" }).click();
  await expect(row).toHaveCount(1);
  await expect.poll(documents).toEqual([true]);
});
