import { expect, test, type Page } from "@playwright/test";
import { marks, openPdf, reader } from "./pdf";
import { sql } from "./queue";

const button = (page: Page) => page.getByRole("button", { name: "Box", exact: true });
const meaning = (page: Page, term = "Diagram, page 1") => page.getByRole("textbox", { name: `Meaning of ${term}`, exact: true });
const outline = (page: Page) => page.locator("[data-highlight]");
const boxes = async (userId: string) =>
  (await sql()`select term, meaning, page, boxed, rects from notes where owner = ${userId} order by created_at`) as { term: string; meaning: string; page: number; boxed: boolean; rects: { x: number; y: number; w: number; h: number }[] }[];

const settled = (page: Page) => page.getByRole("region", { name: "PDF", exact: true }).evaluate((pane) => Promise.allSettled(pane.getAnimations({ subtree: true }).map((each) => each.finished)));

/** A point on the first page, by its share of it. */
async function pointAt(page: Page, x: number, y: number) {
  const sheet = (await page.locator('[data-page="1"]').boundingBox())!;
  return { x: Math.round(sheet.x + x * sheet.width), y: Math.round(sheet.y + y * sheet.height) };
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const [start, end] = [await pointAt(page, ...from), await pointAt(page, ...to)];
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
}

/** Where the outline is, as shares of its page. */
async function placed(page: Page) {
  const [sheet, box] = [(await page.locator('[data-page="1"] canvas').boundingBox())!, (await outline(page).boundingBox())!];
  return [(box.x - sheet.x) / sheet.width, (box.y - sheet.y) / sheet.height, box.width / sheet.width, box.height / sheet.height];
}

test("a drag boxes a part of the page, ready to explain", async ({ page }) => {
  const { userId } = await openPdf(page, "boxer", [["Process states", "Ready, running, waiting."], ["Two"]]);
  await settled(page);
  await button(page).click();
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("g");
  // A slip isn't a box, and the next drag still is.
  await drag(page, [0.2, 0.2], [0.21, 0.21]);
  await drag(page, [0.6, 0.4], [0.1, 0.05]);
  await expect(meaning(page)).toBeFocused();
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.type("The three states.");
  await expect.poll(async () => (await boxes(userId))[0]?.meaning).toBe("The three states.");
  const [saved, ...others] = await boxes(userId);
  expect(others).toEqual([]);
  expect(saved).toMatchObject({ term: "Diagram, page 1", page: 1, boxed: true });
  const { x, y, w, h } = saved!.rects[0]!;
  for (const [value, wanted] of [[x, 0.1], [y, 0.05], [w, 0.5], [h, 0.35]]) expect(value).toBeCloseTo(wanted!, 1);
  expect(await marks(userId)).toEqual([]);

  // An outline, so the figure shows through, and it stays on it at any size.
  await expect(outline(page)).toHaveCount(1);
  expect(await outline(page).locator("span").first().evaluate((line) => [getComputedStyle(line).borderTopWidth, getComputedStyle(line).backgroundColor])).toEqual(["2px", "rgba(0, 0, 0, 0)"]);
  for (const zoom of ["Zoom in", "Zoom out", "Zoom out"]) {
    await page.getByRole("button", { name: zoom }).click();
    await expect.poll(async () => (await placed(page)).every((value, index) => Math.abs(value - [x, y, w, h][index]!) < 0.01)).toBe(true);
  }

  // Undo brings it back as a box.
  await page.getByRole("button", { name: "Delete Diagram, page 1" }).click();
  await expect(outline(page)).toHaveCount(0);
  await expect.poll(async () => (await boxes(userId)).length).toBe(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await boxes(userId))[0]?.boxed).toBe(true);
  await page.reload();
  await expect(outline(page).locator("span").first()).toHaveCSS("border-top-width", "2px");

  await button(page).click();
  await page.keyboard.press("Escape");
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
  await drag(page, [0.2, 0.5], [0.6, 0.7]);
  await page.waitForTimeout(300);
  expect(await boxes(userId)).toHaveLength(1);
});

test("the keyboard places a box, or calls it off", async ({ page }) => {
  const { userId } = await openPdf(page, "boxkeys", 2);
  await settled(page);
  const box = page.getByRole("application", { name: /^Box on page 1/ });
  await button(page).focus();
  await page.keyboard.press("Enter");
  await expect(box).toBeFocused();
  await expect(box).toBeInViewport();
  await page.keyboard.press("l");
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(button(page)).toBeFocused();

  await page.keyboard.press("Enter");
  for (const key of ["ArrowLeft", "ArrowLeft", "ArrowDown", "Shift+ArrowRight", "Shift+ArrowUp"]) await page.keyboard.press(key);
  await page.keyboard.press("Enter");
  await expect(meaning(page)).toBeFocused();
  await expect.poll(() => boxes(userId)).toEqual([{ term: "Diagram, page 1", meaning: "", page: 1, boxed: true, rects: [{ x: 0.28, y: 0.385, w: 0.41, h: 0.24 }] }]);
  expect(await marks(userId)).toEqual([]);
});

test.describe("by touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });

  test("a finger boxes a part of a scanned page, and the page stays still", async ({ page }) => {
    const { userId } = await openPdf(page, "boxfinger", [[], [], []]);
    await settled(page);
    await button(page).tap();
    const scrolled = () => reader(page).evaluate((pane) => pane.scrollTop);
    const before = await scrolled();
    const [from, to] = [await pointAt(page, 0.2, 0.7), await pointAt(page, 0.8, 0.2)];
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    for (let step = 1; step <= 8; step++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8 }] });
    }
    expect(await scrolled()).toBe(before);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(meaning(page)).toBeFocused();
    await expect.poll(async () => (await boxes(userId))[0]?.boxed).toBe(true);
  });
});
