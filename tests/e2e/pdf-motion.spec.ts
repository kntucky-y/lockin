import { expect, test } from "@playwright/test";
import { openPdf } from "./pdf";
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
