import { expect, test } from "@playwright/test";
import { openPdf, strip } from "./pdf";
import { sql } from "./queue";

test("the strip fills from left to right, once", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "filler", 24);
  await sql()`insert into page_marks (owner, document_id, page, state) select ${userId}, ${documentId}, page, 'got_it' from generate_series(1, 24) page`;
  await page.reload();
  const fills = page.locator("[data-current] .strip-fill");
  await expect(fills).toHaveCount(24);
  const delays = await fills.evaluateAll((all) => all.map((each) => parseFloat(getComputedStyle(each).animationDelay)));
  expect(delays).toEqual([...delays].sort((a, b) => a - b));
  expect(new Set(delays).size).toBe(24);
  // All of it is over within a second and a half.
  expect(delays.at(-1)! + 0.6).toBeLessThanOrEqual(1.5);
  await expect(fills.first()).toHaveCSS("animation-name", "none");
  // Bars drawn again for another width don't play it again.
  await page.setViewportSize({ width: 900, height: 700 });
  await expect(fills.first()).toHaveCSS("animation-name", "none");
});

test("a new highlight sweeps across its words, and only then", async ({ page }) => {
  await openPdf(page, "sweeper", Array.from({ length: 24 }, () => ["Starvation"]));
  const word = page.locator('[data-page="1"] .textLayer span').first();
  await expect(word).toBeVisible();
  const mark = page.locator('[data-page="1"] [data-highlight]');
  await page.evaluate(() => {
    const names: string[] = [];
    document.addEventListener("animationstart", (event) => names.push(event.animationName));
    Object.assign(window, { names });
  });
  const swept = () => page.evaluate(() => (window as unknown as { names: string[] }).names.filter((name) => name === "sweep").length);
  await word.dblclick();
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await expect(mark).toHaveCount(1);
  await expect.poll(swept).toBe(1);

  // Drawn again after scrolling away, it is simply there.
  await strip(page).fill("20");
  await expect(mark).toHaveCount(0);
  await strip(page).fill("1");
  await expect(mark).toHaveCount(1);
  expect(await swept()).toBe(1);
});
