import { neon } from "@neondatabase/serverless";
import { expect, test, type Page, type Route } from "@playwright/test";
import { signInAs } from "./helpers";
import type { Name } from "./names";

const sql = () => neon(process.env.DATABASE_URL_OWNER ?? "");
const bar = (page: Page) => page.getByRole("link", { name: /^Profile/ });
const back = (page: Page) => page.getByRole("link", { name: "Back to Library" });
const documents = (page: Page) => page.getByRole("list", { name: "Documents" });
const subjects = (page: Page) => page.getByRole("navigation", { name: "Subjects" });
const studied = (page: Page) => page.locator('[data-studied="true"]');

// Two subjects, three documents in the first, and study days counted back from today.
async function seed(page: Page, name: Name, ago: number[] = []) {
  const { userId } = await signInAs(page, name);
  const db = sql();
  const [first] = await db`insert into subjects (owner, name, hue, strength) values (${userId}, 'First', 247, 30) returning id`;
  await db`insert into subjects (owner, name, hue, strength, created_at) values (${userId}, 'Second', 12, 34, now() + interval '1 second')`;
  for (const [index, title] of ["Alpha", "Beta", "Gamma"].entries()) {
    await db`insert into documents (owner, subject_id, title, created_at) values (${userId}, ${first!.id}, ${title}, now() - ${index} * interval '1 second')`;
  }
  await page.goto("/");
  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  const dates = ago.map((days) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10));
  await db`insert into study_days (owner, day) select ${userId}, unnest(${dates}::date[])`;
  if (dates.length) await page.reload();
  return { userId, today };
}

// Slows every animation down, so a test can act while one is still running.
async function slow(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  const rate = (playbackRate: number) => cdp.send("Animation.setPlaybackRate", { playbackRate });
  await rate(0.02);
  return rate;
}

const moving = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((each) => each.playState === "running")
      .map((each) => (each.effect as KeyframeEffect).pseudoElement ?? (each as CSSAnimation).animationName ?? "script"),
  );

async function choose(page: Page, menu: string, item: string) {
  await page.getByRole("button", { name: menu }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("lights the studied days in date order, all within 1.5 s", async ({ page }) => {
  // Every second day, so lit and unlit alternate.
  await seed(page, "wave", Array.from({ length: 50 }, (_, n) => n * 2));
  await bar(page).click();
  await expect(studied(page).first()).toBeVisible();
  const cells = await page.locator("[data-studied]").evaluateAll((all) =>
    all.map((cell) => {
      const fill = cell.querySelector(".flame-fill");
      return {
        studied: cell.getAttribute("data-studied") === "true",
        delay: fill ? parseFloat(getComputedStyle(fill).animationDelay) * 1000 : null,
        flickers: fill ? getComputedStyle(fill).animationName.includes("flame-flicker") : false,
      };
    }),
  );
  for (const cell of cells) expect(cell.delay !== null).toBe(cell.studied);
  const delays = cells.flatMap((cell) => (cell.delay === null ? [] : [Math.round(cell.delay)]));
  expect(delays).toEqual(delays.map((_, index) => index * 16));
  expect(delays.at(-1)! + 460).toBeLessThanOrEqual(1500);
  // Only today's, which is the last cell.
  expect(cells.map((cell) => cell.flickers).lastIndexOf(true)).toBe(cells.length - 1);
  expect(cells.filter((cell) => cell.flickers)).toHaveLength(1);
  // The big flame is lit with the day studied.
  await expect(page.getByRole("region", { name: "Streak" }).locator(".flame-fill").first()).toBeAttached();
});

test("ignites the top bar flame with one ring when the day is first studied", async ({ page }) => {
  const { userId, today } = await seed(page, "ring");
  await expect(page.getByRole("link", { name: "Profile, 0 day streak" })).toBeVisible();
  await expect(bar(page).locator(".flame-fill")).toHaveCount(0);

  await sql()`insert into study_days (owner, day) values (${userId}, ${today})`;
  // Any save brings the days again to the page already on screen.
  await choose(page, "Options for First", "Edit subject");
  await page.locator("dialog[open]").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Profile, 1 day streak" })).toBeVisible();
  await expect(bar(page).locator(".flame-fill")).toHaveCSS("animation-name", "flame-ignite");
  await expect(bar(page).locator(".flame-ring")).toHaveCSS("animation-name", "flame-ring");

  // A page that opens already lit has no ring.
  await page.reload();
  await expect(bar(page).locator(".flame-fill")).toBeAttached();
  await expect(bar(page).locator(".flame-ring")).toHaveCount(0);
});

test("takes a click while a transition is running", async ({ page }) => {
  await seed(page, "midway", [0]);
  // The loading screen is fetched ahead, which the flame needs somewhere to travel to.
  const fetched = page.waitForResponse((response) => {
    const segment = response.request().headers()["next-router-segment-prefetch"];
    return response.url().includes("/profile") && segment !== "/_tree";
  });
  await page.reload();
  await (await fetched).finished();
  const rate = await slow(page);
  const running = (name: string) => expect.poll(() => moving(page)).toContain(name);

  // The flame and the initial travel, and the way back is clickable meanwhile.
  await bar(page).click();
  await running("::view-transition-group(streak-flame)");
  await running("::view-transition-group(profile-initial)");
  await back(page).click();
  await expect(page).toHaveURL("/");
  // Nothing clicks, so what arrives next waits for the slowed screen to finish.
  await rate(1);

  // A row leaves, and the one moving into its place still opens its menu.
  await expect(documents(page).getByRole("listitem")).toHaveCount(3);
  await rate(0.02);
  await choose(page, "Options for Alpha", "Move to Second");
  await expect(documents(page).getByRole("listitem")).toHaveCount(2);
  expect((await moving(page)).some((name) => name.startsWith("::view-transition-old"))).toBe(true);
  await page.getByRole("button", { name: "Options for Gamma" }).click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await page.keyboard.press("Escape");

  // The theme still cross-fades, even over another transition.
  await page.getByRole("button", { name: /^Switch to/ }).click();
  await running("::view-transition-new(root)");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("moves only what changed after a save, and slides the highlight", async ({ page }) => {
  await seed(page, "settle");
  await page.waitForTimeout(1500);
  await choose(page, "Options for Beta", "Rename");
  await page.locator("dialog[open]").getByLabel("Title").fill("Delta");
  await page.locator("dialog[open]").getByRole("button", { name: "Save" }).click();
  await expect(documents(page).getByRole("link", { name: "Delta" })).toBeVisible();
  const rising = () => documents(page).evaluate((list) => [...list.children].flatMap((row) => row.getAnimations()).filter((each) => each.playState === "running").length);
  expect(await rising()).toBe(0);

  await slow(page);
  await subjects(page).getByRole("link", { name: "Second" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Second" })).toBeVisible();
  const highlight = subjects(page).locator('[aria-current="page"] [data-highlight]');
  await expect.poll(() => highlight.evaluate((element) => element.getAnimations().length)).toBe(1);
});

test("brings a menu in, and fades it away", async ({ page }) => {
  await seed(page, "fading");
  await page.getByRole("button", { name: "Options for Alpha" }).click();
  // By attribute: a closing menu is already hidden from the accessibility tree.
  const menu = page.locator('[role="menu"][aria-label="Options for Alpha"]');
  await expect(menu).toHaveCSS("transition-duration", "0.2s");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCSS("transition-duration", "0.15s");
  await expect(menu).toBeHidden();
});

test("brings a message in, and fades it away", async ({ page }) => {
  await seed(page, "telling");
  // The exit is over too fast to catch by looking.
  await page.evaluate(() => {
    const names: string[] = [];
    document.addEventListener("animationstart", (event) => names.push(event.animationName));
    Object.assign(window, { names });
  });
  await choose(page, "Options for Alpha", "Move to Second");
  const message = page.getByRole("status").getByText("Moved to Second");
  await expect(message).toBeVisible();
  await expect(message).toHaveCount(0, { timeout: 10_000 });
  const played = await page.evaluate(() => (window as unknown as { names: string[] }).names.filter((name) => name.startsWith("toast")));
  expect(played).toEqual(["toast-in", "toast-out"]);
});

test("stays still when motion is reduced, and lets a keyboard through the same way", async ({ page }) => {
  await seed(page, "quiet", [0, 1]);
  const focused = () => page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.getAttribute("aria-label")}`);
  const journey = async () => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(bar(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(studied(page)).toHaveCount(2);
    const onProfile = await focused();
    await back(page).focus();
    await page.keyboard.press("Enter");
    await expect(documents(page)).toBeVisible();
    return [onProfile, await focused()];
  };
  const withMotion = await journey();
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await journey()).toEqual(withMotion);

  await bar(page).click();
  await expect(studied(page)).toHaveCount(2);
  await page.waitForTimeout(100);
  expect(await moving(page)).toEqual([]);
  await expect(page.locator(".flame-fill").first()).toHaveCSS("opacity", "1");
  await expect(page.locator(".count-strip").first()).toHaveCSS("opacity", "0");
  await expect(page.getByRole("listitem").filter({ hasText: "Notes explained" })).toHaveText("Notes explained0");
  await back(page).click();
  await subjects(page).getByRole("link", { name: "Second" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Second" })).toBeVisible();
  await page.waitForTimeout(50);
  expect(await moving(page)).toEqual([]);
});

test("works without view transitions", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(Document.prototype, "startViewTransition"));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await seed(page, "plain", [0]);
  expect(await page.evaluate(() => "startViewTransition" in document)).toBe(false);
  await bar(page).click();
  await expect(studied(page)).toHaveCount(1);
  await back(page).click();
  await choose(page, "Options for Alpha", "Move to Second");
  await expect(documents(page).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("status").filter({ hasText: "Moved to Second" })).toBeVisible();
  await subjects(page).getByRole("link", { name: "Second" }).click();
  await expect(documents(page).getByRole("link", { name: "Alpha" })).toBeVisible();
  await page.getByRole("button", { name: /^Switch to/ }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  expect(errors).toEqual([]);
});

test("counts the profile's numbers up once, and reads only the final value", async ({ page }) => {
  await seed(page, "counting", Array.from({ length: 30 }, (_, n) => n));
  await bar(page).click();
  const card = page.getByRole("region", { name: "Streak" });
  const number = card.locator(".count").first();
  await expect(number).toHaveText("30");
  // The strip climbs from nothing, and holds the place of the final width.
  await expect(number.locator(".count-strip")).toHaveAttribute("data-strip", /^0\n[\d\n]+\n30$/);
  await expect(number.locator(".count-strip")).toHaveAttribute("aria-hidden", "true");
  await expect(card).toMatchAriaSnapshot(`- paragraph: 30 days`);
  await expect(number.locator(".count-strip")).toHaveCSS("opacity", "0");
});

test("takes a message away even with animations turned off", async ({ page }) => {
  await seed(page, "unstyled");
  // As a user style or a tool might, so no animation ever ends.
  await page.addStyleTag({ content: "*, ::before, ::after { animation: none !important }" });
  await choose(page, "Options for Alpha", "Move to Second");
  const message = page.getByRole("status").getByText("Moved to Second");
  await expect(message).toBeVisible();
  await expect(message).toHaveCount(0, { timeout: 10_000 });
});

test("ends the screen transition within 300 ms, the old screen gone before the new one shows", async ({ page }) => {
  await seed(page, "timing", [0]);
  const fetched = page.waitForResponse((response) => {
    const segment = response.request().headers()["next-router-segment-prefetch"];
    return response.url().includes("/profile") && segment !== "/_tree";
  });
  await page.reload();
  await (await fetched).finished();
  await slow(page);
  const timings = () =>
    page.evaluate(() =>
      document.getAnimations().flatMap((each) => {
        const pseudo = (each.effect as KeyframeEffect).pseudoElement;
        if (!pseudo?.startsWith("::view-transition")) return [];
        const { delay, endTime } = each.effect!.getComputedTiming();
        return [{ pseudo, name: (each as CSSAnimation).animationName, delay: Number(delay), end: Number(endTime) }];
      }),
    );
  for (const go of [bar(page), back(page)]) {
    await go.click();
    await expect.poll(async () => (await timings()).map((each) => each.pseudo)).toContain("::view-transition-group(streak-flame)");
    const all = await timings();
    expect(all.filter((each) => each.end > 300.5)).toEqual([]);
    const coming = all.find((each) => each.name === "screen-in")!;
    const going = all.filter((each) => each.pseudo.startsWith("::view-transition-old(_") && each.name.endsWith("-out"));
    expect(going.length).toBeGreaterThan(0);
    for (const each of going) expect(each.end).toBeLessThanOrEqual(coming.delay);
  }
});

test("shows a loading screen nothing of the person before a sign-in", async ({ page, context }) => {
  await seed(page, "shared", [0]);
  const initial = page.locator("header span.size-10");
  const flame = page.getByRole("region", { name: "Streak" }).locator(".flame-fill");
  // Holds the profile itself back, which leaves its loading screen up.
  const held = async () => {
    const waiting: Route[] = [];
    await page.route("**/profile**", (route) => (route.request().headers()["next-router-prefetch"] ? route.fallback() : void waiting.push(route)));
    await bar(page).click();
    await expect(page.getByRole("status").getByText("Loading your profile")).toBeAttached();
    return async () => {
      await expect.poll(() => waiting.length).toBeGreaterThan(0);
      for (const route of waiting) await route.continue();
      await page.unroute("**/profile**");
      await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    };
  };

  await page.reload({ waitUntil: "load" });
  await expect(bar(page)).toHaveAccessibleName("Profile, 1 day streak");
  let release = await held();
  await expect(initial).toHaveText("S");
  await expect(flame).toHaveCount(1);
  await release();
  await back(page).click();
  await expect(documents(page)).toBeVisible();

  // Anyone signing in, in this tab or another, comes through this page.
  const other = await context.newPage();
  const mark = () => page.evaluate(() => localStorage.getItem("lockin-sign-in"));
  const before = await mark();
  await other.goto("/sign-in");
  // Written by an effect, which can run after the page is shown and loaded.
  await expect.poll(mark).not.toBe(before);

  release = await held();
  await expect(initial).toHaveText("");
  await expect(flame).toHaveCount(0);
  await release();
});
