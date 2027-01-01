import { mkdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

const sql = () => neon(process.env.DATABASE_URL_OWNER ?? "");
const bar = (page: Page) => page.getByRole("link", { name: /^Profile/ });

// Set SHOTS to a folder to keep pictures of what these tests see.
async function shoot(page: Page, name: string) {
  const folder = process.env.SHOTS;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  for (const [width, theme] of [[1280, "light"], [1280, "dark"], [375, "light"], [375, "dark"]] as const) {
    await page.setViewportSize({ width, height: 812 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
    await page.screenshot({ path: `${folder}/${name}-${width}-${theme}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 812 });
}

test("sends a signed-out visitor from the profile to sign-in", async ({ page }) => {
  await page.goto("/profile");
  await expect(page).toHaveURL("/sign-in");
});

// A zone far from the server's, so the browser's day is often not the server's.
test.describe("far from the server", () => {
  test.use({ timezoneId: "Pacific/Kiritimati" });

  test("shows a streak in the top bar and on the profile", async ({ page, browser }) => {
    const { userId } = await signInAs(page, "streak");
    await page.goto("/");
    const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
    const ago = (days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
    // A hundred days to today, and a longer run before it.
    const days = [...Array.from({ length: 100 }, (_, n) => ago(n)), ...Array.from({ length: 120 }, (_, n) => ago(n + 101))];
    const db = sql();
    await db`insert into study_days (owner, day) select ${userId}, unnest(${days}::date[])`;
    const [subject] = await db`insert into subjects (owner, name, hue, strength) values (${userId}, ${"x".repeat(60)}, 247, 30) returning id`;
    const [doc] = await db`insert into documents (owner, subject_id, title) values (${userId}, ${subject!.id}, 'Made-up lecture') returning id`;
    await db`insert into notes (id, owner, document_id, term, meaning, color)
      values (gen_random_uuid(), ${userId}, ${doc!.id}, 'made-up', 'explained', 'blue'), (gen_random_uuid(), ${userId}, ${doc!.id}, 'another', '', 'pink')`;
    await db`insert into page_marks (owner, document_id, page, state)
      values (${userId}, ${doc!.id}, 1, 'got_it'), (${userId}, ${doc!.id}, 2, 'got_it'), (${userId}, ${doc!.id}, 3, 'look_again')`;

    await page.reload();
    await expect(page.getByRole("link", { name: "Profile, 100 day streak" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
    await shoot(page, "library");
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const box = (await bar(page).boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);

    // The keyboard reaches it, after the search field and the theme button.
    for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
    await expect(bar(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/profile");
    await expect(page.getByRole("heading", { level: 1, name: "streak" })).toBeVisible();
    await expect(page.getByText("100 days", { exact: true })).toBeVisible();
    await expect(page.getByText("Longest: 120 days")).toBeVisible();
    const weekday = (new Date(today).getUTCDay() + 6) % 7;
    const shown = days.filter((day) => day >= ago(weekday + 11 * 7)).length;
    await expect(page.getByRole("img", { name: `Studied on ${shown} of the last 12 weeks' days` })).toBeVisible();
    await expect(page.locator('[data-studied="true"]')).toHaveCount(shown);
    await expect(page.locator("[data-studied]")).toHaveCount(11 * 7 + weekday + 1);
    // Weeks run across and weekdays down, so today is in the last column, on its own weekday's row.
    const cells = page.locator("[data-studied]");
    const [first, last] = [(await cells.first().boundingBox())!, (await cells.last().boundingBox())!];
    const step = first.width + 6;
    expect([Math.round((last.x - first.x) / step), Math.round((last.y - first.y) / step)]).toEqual([11, weekday]);
    for (const [label, value] of [["Notes explained", "1"], ["Pages marked Got it", "2"], ["Pages to look at again", "1"]]) {
      await expect(page.getByRole("listitem").filter({ hasText: label })).toHaveText(`${label}${value}`);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await shoot(page, "profile");

    await page.getByRole("link", { name: "Back to Library" }).click();
    await expect(page).toHaveURL("/");

    // Without scripts the streamed page never swaps in, which leaves the loading screen up.
    const still = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() });
    const waiting = await still.newPage();
    await waiting.goto("/profile");
    await expect(waiting.getByRole("status").getByText("Loading your profile")).toBeAttached();
    await shoot(waiting, "loading-profile");
    await waiting.goto("/");
    await expect(waiting.getByRole("link", { name: "Profile", exact: true })).toBeVisible();
    await shoot(waiting, "loading-library");
    await still.close();
  });
});

test("shows a new person the empty profile, and signs them out", async ({ page }) => {
  await signInAs(page, "fresh");
  await page.goto("/");
  await page.getByRole("link", { name: "Profile, 0 day streak" }).click();
  await expect(page.getByRole("region", { name: "Streak" }).locator(".flame-fill")).toHaveCount(0);
  await expect(page.getByText("No streak yet")).toBeVisible();
  await expect(page.getByText("Save a note or mark a page to start one.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Studied on 0 of the last 12 weeks' days" })).toBeVisible();
  await shoot(page, "empty");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
});

test("names the page plainly for a sign-in without a name", async ({ page }) => {
  const { userId } = await signInAs(page, "leaver");
  await sql()`update neon_auth."user" set name = '' where id = ${userId}`;
  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Your profile" })).toBeVisible();
  // No name, so no initial: the person icon stands in.
  await expect(page.locator("header .lucide-user")).toBeVisible();
  // The server doesn't know the browser's date, so its page states no count.
  expect(await (await page.request.get("/profile")).text()).not.toContain("Studied on");
});

test("says one day in the singular", async ({ page }) => {
  const { userId } = await signInAs(page, "single");
  await page.goto("/");
  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  await sql()`insert into study_days (owner, day) values (${userId}, ${today})`;
  await page.goto("/profile");
  await expect(page.getByText("1 day", { exact: true })).toBeVisible();
  await expect(page.getByText("Longest: 1 day", { exact: true })).toBeVisible();
});

test("loads the profile in the shape of what arrives", async ({ page, browser }) => {
  const { userId } = await signInAs(page, "shape");
  await sql()`insert into study_days (owner, day) values (${userId}, current_date)`;
  // Without scripts the streamed page never swaps in, which leaves the loading screen up.
  const still = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() });
  const waiting = await still.newPage();
  for (const width of [375, 1280]) {
    const boxes = async (on: Page) => {
      await on.setViewportSize({ width, height: 900 });
      await on.emulateMedia({ reducedMotion: "reduce" });
      await on.goto("/profile");
      const parts = on.locator("main:visible > *");
      await expect(parts).toHaveCount(2);
      await on.waitForTimeout(200);
      return parts.evaluateAll((all) => all.map((each) => [Math.round(each.getBoundingClientRect().top), Math.round(each.getBoundingClientRect().height)]));
    };
    expect(await boxes(waiting)).toEqual(await boxes(page));
  }
  await still.close();
});

test("doesn't bring the empty streak in a second time", async ({ page }) => {
  await signInAs(page, "blank");
  await page.goto("/");
  await page.getByRole("link", { name: "Profile, 0 day streak" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  // The loading screen already showed these words, so they must not fade in again.
  await expect(page.getByText("No streak yet").locator("..")).toHaveCSS("animation-name", "none");
});
