import { expect, test, type Page, type Route } from "@playwright/test";
import { isStorage, openPdf, reader, strip } from "./pdf";
import { sql } from "./queue";

const dots = (page: Page, number: number) => page.locator(`[data-page="${number}"] .dots`);
const running = (page: Page) =>
  page.evaluate(() => document.getAnimations().flatMap((each) => (each.playState === "running" ? [(each as CSSAnimation).animationName ?? "other"] : [])));

// PDF.js draws a page in animation frames, so holding them holds the page.
async function holdDrawing(page: Page) {
  await page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    const held: FrameRequestCallback[] = [];
    let holding = false;
    window.requestAnimationFrame = (callback) => (holding ? held.push(callback) : real(callback));
    Object.assign(window, {
      hold: (on: boolean) => {
        holding = on;
        if (!on) for (const callback of held.splice(0)) real(callback);
      },
    });
  });
  return (on: boolean) => page.evaluate((on) => (window as unknown as { hold: (on: boolean) => void }).hold(on), on);
}

test("dots hold a page's place until it is drawn, then lift", async ({ page }) => {
  const hold = await holdDrawing(page);
  await openPdf(page, "dotted", 24);
  await expect(dots(page, 1)).toHaveCSS("opacity", "0");

  await hold(true);
  await strip(page).fill("15");
  await expect(dots(page, 15)).toHaveCSS("opacity", "1");
  // They never take a click or a selection meant for the page.
  await expect(dots(page, 15)).toHaveCSS("pointer-events", "none");
  await hold(false);
  await expect(dots(page, 15)).toHaveCSS("opacity", "0");
  await expect(page.locator('[data-page="15"] canvas')).toBeVisible();
  // And none of it goes on moving.
  await expect.poll(() => running(page)).toEqual([]);
});

test("a PDF that takes a while opens as dots, not as a blank", async ({ page }) => {
  const { documentId } = await openPdf(page, "holder", 3);
  await page.evaluate(async () => Promise.all((await caches.keys()).map((name) => caches.delete(name))));
  const held: Route[] = [];
  await page.route(isStorage, (route) => void held.push(route));
  await page.goto(`/d/${documentId}`);
  const opening = page.getByRole("region", { name: "PDF", exact: true }).locator(".dots");
  await expect(opening).toHaveCount(1);
  await expect(opening).toHaveCSS("opacity", "1");
  await expect.poll(() => held.length).toBeGreaterThan(0);
  for (const route of held) await route.fallback();
  await expect(page.locator("canvas").first()).toBeVisible();
  for (const each of await opening.all()) await expect(each).toHaveCSS("opacity", "0");
});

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

test("with reduced motion a PDF and its notes simply appear", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { userId, documentId } = await openPdf(page, "stillpdf", 24);
  await sql()`
    insert into notes (id, owner, document_id, term, meaning, color, page, rects)
    values (gen_random_uuid(), ${userId}, ${documentId}, 'Made-up', 'A meaning', 'yellow', 1, '[{"x":0.1,"y":0.1,"w":0.2,"h":0.02}]')`;
  await page.reload();
  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(page.getByLabel("Meaning of Made-up")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator(".dots").first()).toBeHidden();
  await reader(page).focus();
  await page.keyboard.press("g");
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 2, not marked");
  await page.waitForTimeout(50);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("a PDF waits in its own shape, and its Library link keeps the subject", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "halfway", 3);
  const [second] = await sql()`insert into subjects (owner, name, hue, strength, created_at) values (${userId}, 'Second', 12, 34, now() + interval '1 second') returning id`;
  await sql()`update documents set subject_id = ${second!.id} where id = ${documentId}`;
  const held: Route[] = [];
  await page.goto(`/?s=${second!.id}`);
  await page.waitForLoadState("networkidle");
  await page.route("**/d/**", (route) => {
    const headers = route.request().headers();
    return headers["next-router-prefetch"] || headers["next-router-segment-prefetch"] ? route.continue() : void held.push(route);
  });
  await page.getByRole("link", { name: /^CPU scheduling/ }).click();
  await expect(page.getByText("Loading your PDF")).toBeAttached();
  await expect(page.locator("main .dots")).toHaveCSS("opacity", "1");
  await expect(page.getByRole("link", { name: "Library" })).toHaveAttribute("href", `/?s=${second!.id}`);
  // The panes are where the real ones will be.
  const panes = () => page.locator("main .rounded-pane").evaluateAll((all) => all.map((each) => [each.clientWidth, each.clientHeight]));
  const waiting = await panes();
  expect(waiting).toHaveLength(2);
  for (const route of held) await route.continue();
  await expect(page.locator("canvas").first()).toBeVisible();
  expect(await panes()).toEqual(waiting);
  // They were already there, so they don't fade out to rise again.
  for (const pane of await page.locator("main .rounded-pane").all()) await expect(pane).toHaveCSS("animation-name", "none");
  await page.unroute("**/d/**");
  await page.reload();
  await expect(page.locator("main .rounded-pane").first()).toHaveCSS("animation-name", "rise");
});
