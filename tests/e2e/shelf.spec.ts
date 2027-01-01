import { expect, test, type Page, type Route } from "@playwright/test";
import { signInAs } from "./helpers";
import type { Name } from "./names";
import { openPdf } from "./pdf";
import { sql } from "./queue";

const shelf = (page: Page) => page.getByRole("navigation", { name: "Subjects" });
const book = (page: Page, number: number) => shelf(page).getByRole("link", { name: `Subject ${number}`, exact: false }).and(page.locator(`[data-index="${number - 1}"]`));
const title = (page: Page) => page.getByRole("heading", { level: 1 });

/** Twelve subjects, "Subject 1" to "Subject 12", each with one class note named after it. */
async function setup(page: Page, name: Name) {
  const { userId } = await signInAs(page, name);
  const rows = await sql()`
    with made as (
      insert into subjects (owner, name, hue, strength, created_at)
      select ${userId}, 'Subject ' || n, n * 29, 30, now() - interval '1 hour' + n * interval '1 second' from generate_series(1, 12) n
      returning id, name, created_at
    ), noted as (
      insert into documents (owner, subject_id, title) select ${userId}, id, name || ' notes' from made
    )
    select id, name from made order by created_at`;
  return { userId, ids: rows.map((row) => String(row.id)) };
}

/** Everything about the page says this is the chosen one, and it stands in the middle. */
async function chosen(page: Page, number: number, id: string) {
  await expect(title(page)).toHaveText(`Subject ${number}`);
  await expect(shelf(page).locator('[aria-current="page"]')).toHaveCount(1);
  await expect(book(page, number)).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("list", { name: "Documents" }).getByRole("link")).toContainText([`Subject ${number} notes`]);
  expect(new URL(page.url()).searchParams.get("s")).toBe(id);
  const middle = () =>
    book(page, number).evaluate((element) => {
      const [slot, rail] = [element.parentElement!.getBoundingClientRect(), element.parentElement!.parentElement!.getBoundingClientRect()];
      return Math.abs(slot.x + slot.width / 2 - (rail.x + rail.width / 2));
    });
  await expect.poll(middle).toBeLessThan(2);
  // Playwright scrolls whatever it can't click yet, and the screen is still while it is arriving.
  await expect(page.locator("html:active-view-transition")).toHaveCount(0);
}

test("steps, clicks, drags and keys each choose a subject, and ask the server for nothing", async ({ page }) => {
  const { ids } = await setup(page, "stepper");
  await page.goto(`/?s=${ids[5]}`);
  await chosen(page, 6, ids[5]!);
  // Any request for the page would now wait for ever.
  await page.route(/\/\?/, () => {});

  await shelf(page).getByRole("button", { name: "Next subject" }).click();
  await chosen(page, 7, ids[6]!);
  // Quicker than the shelf glides.
  await shelf(page).getByRole("button", { name: "Previous subject" }).click();
  await shelf(page).getByRole("button", { name: "Previous subject" }).click();
  await chosen(page, 5, ids[4]!);
  await book(page, 7).click();
  await chosen(page, 7, ids[6]!);
  // Each notebook in sight takes the click meant for it, also those pulled in towards the middle.
  const missed = () =>
    shelf(page).getByRole("link").evaluateAll((all) =>
      all.flatMap((each) => {
        const { x, y, width, height } = each.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        // The last in sight are faded out, under the buttons.
        return !hit?.closest("nav") || hit.closest("button") || each.contains(hit) ? [] : [each.textContent];
      }),
    );
  expect(await missed()).toEqual([]);

  const box = (await shelf(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 300, y, { steps: 10 });
  // Held a moment first, so it is put down and not thrown.
  await page.waitForTimeout(200);
  await page.mouse.move(x + 301, y);
  await page.mouse.up();
  await chosen(page, 5, ids[4]!);

  await book(page, 5).focus();
  await page.keyboard.press("End");
  await expect(book(page, 12)).toBeFocused();
  await chosen(page, 12, ids[11]!);
  await expect(shelf(page).getByRole("button", { name: "Next subject" })).toBeDisabled();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await chosen(page, 10, ids[9]!);
  await page.keyboard.press("Home");
  await chosen(page, 1, ids[0]!);
  // Nothing before the first.
  await page.keyboard.press("ArrowLeft");
  await expect(book(page, 1)).toBeFocused();
});

test.describe("by touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });

  test("a swipe moves the shelf alone, and lands on a subject", async ({ page }) => {
    const { ids } = await setup(page, "swiper");
    await page.goto(`/?s=${ids[5]}`);
    await chosen(page, 6, ids[5]!);
    await shelf(page).evaluate((element) => element.scrollIntoView({ block: "center" }));
    const box = (await shelf(page).boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.synthesizeScrollGesture", { x: box.width / 2, y: box.y + box.height / 2, xDistance: -272, speed: 600, preventFling: true, gestureSourceType: "touch" });
    await chosen(page, 8, ids[7]!);
    expect(await page.evaluate(() => [window.scrollX, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
  });
});

test("is one Tab stop, and its links still open elsewhere", async ({ page, context }) => {
  const { ids } = await setup(page, "tabber");
  await page.goto(`/?s=${ids[2]}`);
  await chosen(page, 3, ids[2]!);
  await page.getByRole("button", { name: "New subject" }).focus();
  await page.keyboard.press("Tab");
  await expect(book(page, 3)).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await shelf(page).evaluate((element) => element.contains(document.activeElement))).toBe(false);

  const opened = context.waitForEvent("page");
  await book(page, 4).click({ modifiers: ["ControlOrMeta"] });
  const other = await opened;
  await chosen(other, 4, ids[3]!);
  await chosen(page, 3, ids[2]!);
});

test("the browser's Back leaves the Library instead of walking back along the shelf", async ({ page }) => {
  const { ids } = await setup(page, "backer");
  await page.goto("/profile");
  await page.getByRole("link", { name: "Back to Library" }).click();
  await expect(title(page)).toHaveText("Subject 1");
  for (const number of [2, 3, 4]) {
    await shelf(page).getByRole("button", { name: "Next subject" }).click();
    await chosen(page, number, ids[number - 1]!);
  }
  await page.goBack();
  await expect(page).toHaveURL("/profile");
});

test("opens on the subject read last, and says nothing about an id that isn't this person's", async ({ page }) => {
  const { userId, ids } = await setup(page, "lastread");
  await sql()`update documents set read_at = now() where owner = ${userId} and subject_id = ${ids[8]}`;
  for (const path of ["/", "/?s=9f0c9a52-6f0e-4a33-9a49-5a8f2f9d3c11", "/?s=nonsense"]) {
    await page.goto(path);
    await expect(title(page)).toHaveText("Subject 9");
    await expect(book(page, 9)).toHaveAttribute("aria-current", "page");
  }
  // Moving away what was read last doesn't move the person along with it.
  await page.getByRole("button", { name: "Options for Subject 9 notes" }).click();
  await page.getByRole("menuitem", { name: "Move to Subject 2", exact: true }).click();
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await expect(title(page)).toHaveText("Subject 9");
});

test("goes to a new subject, and on to the neighbour of a deleted one", async ({ page }) => {
  const { ids } = await setup(page, "adder");
  await page.goto(`/?s=${ids[3]}`);
  await page.getByRole("button", { name: "New subject" }).click();
  await page.locator("dialog[open]").getByLabel("Name").fill("Thirteenth");
  await page.locator("dialog[open]").getByRole("button", { name: "Add subject" }).click();
  await expect(title(page)).toHaveText("Thirteenth");
  await expect(page.locator('[data-index="12"]')).toHaveAttribute("aria-current", "page");

  const remove = async (name: string) => {
    await page.getByRole("button", { name: `Options for ${name}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Delete subject" }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Delete" }).click();
  };
  // The last has only the one before it.
  await remove("Thirteenth");
  await chosen(page, 12, ids[11]!);
  await expect(book(page, 12)).toBeFocused();
  await book(page, 11).click();
  await chosen(page, 11, ids[10]!);
  await remove("Subject 11");
  await expect(title(page)).toHaveText("Subject 12");
  await expect(shelf(page).getByRole("link", { name: "Subject 12" })).toBeFocused();
});

test("neither turns nor glides when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { ids } = await setup(page, "stillshelf");
  await page.goto(`/?s=${ids[5]}`);
  await chosen(page, 6, ids[5]!);
  const turned = () => shelf(page).getByRole("link").evaluateAll((all) => all.filter((each) => getComputedStyle(each).transform.startsWith("matrix3d")).length);
  expect(await turned()).toBe(0);
  await book(page, 7).click();
  await chosen(page, 7, ids[6]!);
  expect(await turned()).toBe(0);
});

test("fits a phone, where only the shelf goes past the sides", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { ids } = await setup(page, "phoneshelf");
  await page.goto(`/?s=${ids[11]}`);
  await chosen(page, 12, ids[11]!);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // A new width keeps the same one in the middle.
  await page.setViewportSize({ width: 1280, height: 800 });
  await chosen(page, 12, ids[11]!);
});

test("coming back shows what was just read and marked, even before it is saved", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "returner", 24, { lastPage: 7 });
  const held: Route[] = [];
  await page.route("**/api/changes", (route) => void held.push(route));
  await page.locator('[role="region"][aria-label="PDF pages"]').focus();
  await page.keyboard.press("g");
  await expect(page.getByText("Page 8 of 24")).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  const row = page.getByRole("list", { name: "Documents" }).getByRole("listitem");
  await expect(row).toContainText("23 pages left");
  await expect.poll(() => held.length).toBeGreaterThan(0);
  expect(await sql()`select page from page_marks where owner = ${userId}`).toEqual([]);

  // Watched from here on, so that going back to the older data even once is seen.
  await row.evaluate((element) => {
    const seen: string[] = [];
    new MutationObserver(() => seen.push(element.textContent ?? "")).observe(document.body, { subtree: true, childList: true, characterData: true });
    Object.assign(window, { seen });
  });
  await page.unroute("**/api/changes");
  for (const route of held) await route.continue();
  await expect.poll(async () => (await sql()`select page from page_marks where owner = ${userId}`).length).toBe(1);
  await page.waitForTimeout(2000);
  await expect(row).toContainText("23 pages left");
  expect((await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).filter((text) => text && !text.includes("23 pages left"))).toEqual([]);
  await page.reload();
  await expect(row).toContainText("23 pages left");
  expect((await sql()`select last_page from documents where id = ${documentId}`)[0]!.last_page).toBe(8);
});
