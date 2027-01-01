import { expect, test, type Page } from "@playwright/test";
import { openPdf, reader } from "./pdf";
import { setup, sql } from "./queue";

const lockIn = (page: Page) => page.getByRole("button", { name: "Lock in", exact: true });
const choice = (page: Page) => page.locator("dialog[open]");
const time = (page: Page) => page.getByRole("timer");
const stop = (page: Page) => page.getByRole("button", { name: "Stop", exact: true });
const meaning = (page: Page, term: string) => page.getByRole("textbox", { name: `Meaning of ${term}`, exact: true });

/** What a locked-in screen puts away. */
const around = (page: Page) => [page.getByRole("link", { name: "Library" }), page.getByRole("button", { name: /^Switch to/ }), page.getByRole("link", { name: /^Profile/ }), lockIn(page)];
const expectAround = async (page: Page, there: boolean) => {
  for (const each of around(page)) await (there ? expect(each).toBeVisible() : expect(each).toBeHidden());
};
const seconds = async (page: Page) => {
  const [minutes, rest] = (await time(page).innerText()).split(":").map(Number);
  return minutes! * 60 + rest!;
};

test("puts the rest away until the time is up, and says what was finished", async ({ page }) => {
  await page.clock.install();
  const { userId, documentId } = await openPdf(page, "locker", 4);
  const db = sql();
  await db`insert into notes (id, owner, document_id, term, meaning, color) values (gen_random_uuid(), ${userId}, ${documentId}, 'Starvation', '', 'blue'), (gen_random_uuid(), ${userId}, ${documentId}, 'Aging', 'Raises priority.', 'blue')`;
  await db`insert into page_marks (owner, document_id, page, state) values (${userId}, ${documentId}, 4, 'got_it')`;
  await page.reload();
  await expectAround(page, true);
  await expect(time(page)).toHaveCount(0);

  await lockIn(page).click();
  await expect(choice(page).getByRole("radio")).toHaveCount(3);
  await expect(choice(page).getByRole("radio", { name: "25 minutes" })).toBeChecked();
  await choice(page).getByRole("button", { name: "Start" }).click();
  await expect(choice(page)).toHaveCount(0);
  await expectAround(page, false);
  expect(await seconds(page)).toBeGreaterThan(24 * 60);

  // A reload goes on with the same time.
  await page.clock.fastForward("10:00");
  await expect.poll(() => seconds(page)).toBeLessThanOrEqual(15 * 60);
  await page.reload();
  await expect(time(page)).toBeVisible();
  expect(await seconds(page)).toBeLessThanOrEqual(15 * 60);
  expect(await seconds(page)).toBeGreaterThan(14 * 60);
  await expectAround(page, false);
  // Coming back to a running one takes focus from nobody.
  await expect(stop(page)).not.toBeFocused();

  await expect(page.locator("canvas").first()).toBeVisible();
  await reader(page).focus();
  await page.keyboard.press("g");
  await meaning(page, "Starvation").fill("Never getting a turn.");
  await page.clock.fastForward("15:00");
  await expect(choice(page).getByText("25 minutes. 1 page got it, 1 note explained.")).toBeVisible();
  // Whoever was typing when it came up doesn't dismiss it with the next word.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(choice(page)).toBeVisible();

  await choice(page).getByRole("button", { name: "Go again" }).click();
  await expect(choice(page)).toHaveCount(0);
  expect(await seconds(page)).toBeGreaterThan(24 * 60);
  await expectAround(page, false);
  await page.clock.fastForward("12:10");
  await stop(page).click();
  // Counted from the new start, so what was done before it is not counted twice.
  await expect(choice(page).getByText("12 minutes. No pages marked this time.")).toBeVisible();
  await choice(page).getByRole("button", { name: "Done" }).click();
  await expect(choice(page)).toHaveCount(0);
  await expect(time(page)).toHaveCount(0);
  await expectAround(page, true);
  await page.reload();
  await expectAround(page, true);
  await expect(time(page)).toHaveCount(0);
});

test("works from the keyboard, and ends when its document is left", async ({ page }) => {
  const { userId, documentId } = await setup(page, "lockkeys");
  await page.getByRole("link", { name: /^Alpha/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Alpha" })).toBeVisible();
  await lockIn(page).focus();
  await page.keyboard.press("Enter");
  await expect(choice(page).getByRole("radio", { name: "25 minutes" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(choice(page).getByRole("radio", { name: "15 minutes" })).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(stop(page)).toBeFocused();
  expect(await seconds(page)).toBeLessThanOrEqual(15 * 60);
  // A screen reader would otherwise say every second.
  await expect(time(page)).not.toHaveAttribute("aria-live", /polite|assertive/);

  await page.keyboard.press("Enter");
  await expect(choice(page).getByText("Less than a minute. No pages marked this time.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(choice(page)).toHaveCount(0);
  await expect(lockIn(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(time(page)).toBeVisible();
  const kept = () => page.evaluate((id) => localStorage.getItem(`lockin-focus:${id}`), userId);
  expect(await kept()).toContain(documentId);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "First" })).toBeVisible();
  await expect(choice(page)).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toBeVisible();
  expect(await kept()).toBeNull();
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1, name: "Alpha" })).toBeVisible();
  await expectAround(page, true);
});

test("never hides that a note isn't saved", async ({ page }) => {
  const { documentId } = await setup(page, "lockfail");
  await page.route("**/api/changes", (route) => route.abort());
  await page.goto(`/d/${documentId}`);
  await lockIn(page).click();
  await choice(page).getByRole("button", { name: "Start" }).click();
  // Nothing under a dialog can be typed in until it has closed.
  await expect(choice(page)).toHaveCount(0);
  await page.getByRole("textbox", { name: "New keyword" }).fill("Aging");
  await page.keyboard.press("Enter");
  const status = page.getByRole("banner").getByText("Not saved yet. Retrying");
  for (const width of [1280, 640, 375]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(status).toBeVisible();
    // Nothing lies over it, the clock least of all.
    expect(await status.evaluate((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return [left + 2, right - 2].every((x) => element.contains(document.elementFromPoint(x, (top + bottom) / 2)));
    }), `at ${width}px`).toBe(true);
    await expect(time(page)).toBeInViewport({ ratio: 1 });
    await expect(stop(page)).toBeInViewport({ ratio: 1 });
  }
});

test("shows the result on a phone that is reading the PDF", async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 375, height: 740 });
  await openPdf(page, "lockphone", 2);
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await lockIn(page).click();
  await choice(page).getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "PDF", exact: true }).click();
  await expect(time(page)).toBeVisible();
  const box = (await stop(page).boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await page.clock.fastForward("25:01");
  await expect(choice(page).getByText("25 minutes. No pages marked this time.")).toBeVisible();
  await choice(page).getByRole("button", { name: "Go again" }).click();
  await expect(choice(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "PDF", exact: true })).toBeFocused();
  // Stop goes away, and the button that started it is behind the other tab.
  await stop(page).click();
  await choice(page).getByRole("button", { name: "Done" }).click();
  await expect(time(page)).toHaveCount(0);
  await expect(reader(page)).toBeFocused();
});

test("signing out takes it along", async ({ page }) => {
  const { userId } = await setup(page, "lockleaver");
  await page.evaluate((id) => localStorage.setItem(`lockin-focus:${id}`, "{}"), userId);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  expect(await page.evaluate((id) => localStorage.getItem(`lockin-focus:${id}`), userId)).toBeNull();
});
