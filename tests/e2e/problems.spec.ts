import { expect, test } from "@playwright/test";
import { openPdf } from "./pdf";

test("a page that fails says so, and can be tried again or left", async ({ page }) => {
  // The PDF pane needs this, so without it the page can't be shown.
  await page.addInitScript(() => {
    const real = Map.groupBy;
    const state = { broken: false };
    Object.assign(window, { state });
    Map.groupBy = ((...args: Parameters<typeof real>) => {
      if (state.broken) throw new Error("Made-up secret detail");
      return real(...args);
    }) as typeof Map.groupBy;
  });
  await openPdf(page, "breaker", 3);
  const broken = (on: boolean) => page.evaluate((on) => void Object.assign((window as unknown as { state: object }).state, { broken: on }), on);
  await broken(true);
  await page.getByLabel("PDF pages").focus();
  // A new highlight list is made for any new note.
  await page.locator('[data-page="1"] .textLayer span').first().dblclick();
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await expect(page.getByRole("heading", { name: "This page didn't load." })).toBeVisible();
  await expect(page.getByText("Made-up secret detail")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await broken(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("canvas").first()).toBeVisible();
  // What was written just before is still there.
  await expect(page.getByRole("list", { name: "Highlights" }).getByRole("listitem")).toHaveCount(1);

  await page.goto("/nowhere/at/all");
  await expect(page.getByRole("heading", { name: "This page doesn't exist." })).toBeVisible();
  await page.getByRole("link", { name: "Go to your Library" }).click();
  await expect(page.getByRole("button", { name: "Import PDF" })).toBeVisible();
});

test("signing out works from a page that failed", async ({ page }) => {
  await page.addInitScript(() => {
    Map.groupBy = () => {
      throw new Error("Made up");
    };
  });
  await openPdf(page, "exiter", 3, { wait: false });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/sign-in/);
});
