import { expect, test } from "@playwright/test";

test.use({ colorScheme: "dark" });

test("follows the system before first paint and remembers the toggle", async ({ page }) => {
  // Records the theme the moment <body> appears, which is before anything can be painted or hydrated.
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.body) return;
      observer.disconnect();
      const root = document.documentElement;
      root.dataset.firstPaint = root.classList.contains("dark") ? "dark" : "light";
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/sign-in");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-first-paint", "dark");
  await expect(html).toHaveClass(/\bdark\b/);

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(html).not.toHaveClass(/\bdark\b/);

  await page.reload();
  await expect(html).toHaveAttribute("data-first-paint", "light");
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
  await expect(html).not.toHaveClass(/\bdark\b/);
});

test("fits a phone, with a toggle big enough to tap", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/sign-in");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  const box = await page.getByRole("button", { name: /Switch to/ }).boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
});

test("stops endless animations, such as a busy spinner, under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sign-in");
  // No page shows a busy button yet, so the element stands in for its spinner.
  const count = await page.evaluate(() => {
    const spinner = document.body.appendChild(document.createElement("span"));
    spinner.style.animation = "spin 1s linear infinite";
    return getComputedStyle(spinner).animationIterationCount;
  });
  expect(count).toBe("1");
});
