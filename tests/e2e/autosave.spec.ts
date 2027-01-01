import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { note, online, queue, queued, saved, setup, sql } from "./queue";

const header = (page: Page) => page.getByRole("banner");
const heard = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const profile = (page: Page) => page.getByRole("link", { name: /^Profile/ });
const back = (page: Page) => page.getByRole("link", { name: "Back to Library" });
const closingWarns = (page: Page) =>
  page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

// Holds every send until the test lets it go.
async function hold(page: Page) {
  const held: Route[] = [];
  await page.route("**/api/changes", (route) => void held.push(route));
  return {
    held,
    async release() {
      for (const route of held) await route.continue();
      await page.unroute("**/api/changes");
    },
  };
}

test("sends a change left from an earlier visit when a page opens", async ({ page }) => {
  const { userId, documentId } = await setup(page, "sending");
  await expect(header(page).getByText(/Saved|Saving/)).toHaveCount(0);
  await queue(page, userId, note(documentId, "osmosis"));
  const sends = await hold(page);
  await page.reload();
  await expect(header(page).getByText("Saving", { exact: true })).toBeVisible();
  await expect(heard(page, "Saving")).toHaveCount(0);
  expect(await closingWarns(page)).toBe(false);
  await sends.release();
  await expect(header(page).getByText("Saved", { exact: true })).toBeVisible();
  await expect(heard(page, "Saved")).toHaveCount(0);
  expect(await saved(userId)).toEqual(["osmosis"]);
  expect(await queued(page, userId)).toEqual([]);
});

test("says it is retrying while the server fails, then recovers", async ({ page }) => {
  const { userId, documentId } = await setup(page, "failing");
  await queue(page, userId, note(documentId, "osmosis"));
  await page.route("**/api/changes", (route) => route.fulfill({ status: 500 }));
  await online(page);
  await expect(header(page).getByText("Not saved yet. Retrying")).toBeVisible();
  await expect(heard(page, "Not saved yet. Retrying")).toHaveCount(1);
  expect(await queued(page, userId)).toEqual(["osmosis"]);
  await page.unroute("**/api/changes");
  await online(page);
  await expect(header(page).getByText("Saved", { exact: true })).toBeVisible();
  await expect(heard(page, "Saved")).toHaveCount(1);
});

test("keeps a change through an expired session", async ({ page }) => {
  const { userId, documentId } = await setup(page, "expired");
  await queue(page, userId, note(documentId, "osmosis"));
  await page.route("**/api/changes", (route) => route.fulfill({ status: 401 }), { times: 1 });
  await online(page);
  await expect(header(page).getByText("Signed out.")).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
  // A page the server still shows to this person is reason to try again.
  await profile(page).click();
  await expect(header(page).getByText("Saved", { exact: true })).toBeVisible();

  await queue(page, userId, note(documentId, "diffusion"));
  await sql()`delete from neon_auth.session where "userId" = ${userId}`;
  await online(page);
  await expect(header(page).getByText("Signed out.")).toBeVisible();
  expect(await queued(page, userId)).toEqual(["diffusion"]);
  expect(await saved(userId)).toEqual(["osmosis"]);
});

test("copies refused notes and clears only those", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { userId, documentId } = await setup(page, "refusal");
  const gone = randomUUID();
  await queue(page, userId, note(gone, "osmosis", "water moving"));
  await queue(page, userId, note(gone, "diffusion"));
  await queue(page, userId, note(documentId, "still waiting"));
  await page.route("**/api/changes", (route) =>
    route.request().postData()!.includes("still waiting") ? route.fulfill({ status: 500 }) : route.continue(),
  );
  await online(page);
  await expect(header(page).getByText("2 changes couldn't be saved")).toBeVisible();
  await expect(heard(page, "2 changes couldn't be saved")).toHaveCount(1);
  await header(page).getByRole("button", { name: "Copy text" }).click();
  await expect(heard(page, "Text copied")).toBeVisible();
  await expect(header(page).getByText("Not saved yet. Retrying")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("osmosis\nwater moving\n\ndiffusion");
  expect(await queued(page, userId)).toEqual(["still waiting"]);
});

test("lets a refused mark be dismissed", async ({ page }) => {
  const { userId } = await setup(page, "dismissing");
  await queue(page, userId, { type: "markPage", documentId: randomUUID(), page: 1, state: "got_it" });
  await online(page);
  await expect(header(page).getByText("1 change couldn't be saved")).toBeVisible();
  await header(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(header(page).getByText("couldn't be saved")).toHaveCount(0);
  expect(await queued(page, userId)).toEqual([]);
  // It was given up, not saved.
  await expect(page.getByText("Saved", { exact: true })).toHaveCount(0);
});

test("leaves every button and link on a phone its whole target", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { userId } = await setup(page, "targets");
  // What a tap near each edge of every button and link lands on, when that isn't the thing itself.
  const stolen = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("header a, header button, nav a, nav button")].flatMap((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        // In a closed dialog.
        if (top === bottom) return [];
        const points = [left + 12, (left + right) / 2, right - 12].flatMap((x) => [[x, top + 1], [x, bottom - 1]] as const);
        return points.flatMap(([x, y]) => {
          if (x < 0 || x > innerWidth) return [];
          const hit = document.elementFromPoint(x, y)?.closest("a, button");
          return hit === element ? [] : [`${element.textContent || element.ariaLabel} at ${Math.round(x)},${Math.round(y)}: ${hit?.textContent}`];
        });
      }),
    );
  const copy = header(page).getByRole("button", { name: "Copy text" });
  const everywhere = async (shown: Locator) => {
    await expect(shown).toBeVisible();
    await expect.poll(stolen).toEqual([]);
    await profile(page).click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(shown).toBeVisible();
    await expect.poll(stolen).toEqual([]);
    await back(page).click();
    await expect(page.getByRole("button", { name: "New subject" })).toBeVisible();
  };

  await queue(page, userId, note(randomUUID(), "osmosis"));
  await online(page);
  await everywhere(copy);
  expect((await copy.boundingBox())!.height).toBeGreaterThanOrEqual(24);

  await page.route("**/api/changes", (route) => route.fulfill({ status: 401 }));
  await queue(page, userId, note(randomUUID(), "diffusion"));
  await online(page);
  await everywhere(header(page).getByRole("link", { name: "Sign in" }));
});

test("clears nothing when the browser refuses to copy", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("NotAllowedError"));
  });
  const { userId } = await setup(page, "nocopy");
  await queue(page, userId, note(randomUUID(), "osmosis", "water moving"));
  await online(page);
  await header(page).getByRole("button", { name: "Copy text" }).click();
  const dialog = page.getByRole("dialog", { name: "Copy this text" });
  await expect(dialog.getByRole("textbox", { name: "Your notes" })).toHaveValue("osmosis\nwater moving");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(header(page).getByText("1 change couldn't be saved")).toBeVisible();
  expect(await queued(page, userId)).toEqual(["osmosis"]);
});

test("still sends when the browser blocks storage, and warns before losing what only the tab holds", async ({ page, context }) => {
  const { userId, documentId } = await setup(page, "blockedstore");
  const errors: Error[] = [];

  const closed = await context.newPage();
  closed.on("pageerror", (error) => errors.push(error));
  await closed.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("SecurityError");
      },
    });
  });
  await closed.goto("/");
  await expect(closed.getByRole("button", { name: "New subject" })).toBeVisible();
  await profile(closed).click();
  await expect(closed.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(errors).toEqual([]);
  await closed.close();

  await queue(page, userId, note(documentId, "osmosis"));
  await queue(page, userId, note(randomUUID(), "refused"));
  await page.addInitScript(() => {
    Storage.prototype.setItem = Storage.prototype.removeItem = () => {
      throw new Error("QuotaExceededError");
    };
  });
  let sends = 0;
  page.on("request", (request) => void (request.url().endsWith("/api/changes") && sends++));
  await page.reload();
  await expect(header(page).getByText("1 change couldn't be saved")).toBeVisible();
  expect(await saved(userId)).toEqual(["osmosis"]);
  expect(sends).toBe(2);
  // Storage still holds the refused change itself, so closing loses nothing.
  expect(await closingWarns(page)).toBe(false);
  // Now only the tab holds it.
  await page.evaluate(() => localStorage.clear());
  expect(await closingWarns(page)).toBe(true);
});

// A refused change that only this tab still holds, which is the one kind a test can make without a screen to type in.
async function onlyInMemory(page: Page, userId: string) {
  await queue(page, userId, note(randomUUID(), "held"));
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("QuotaExceededError");
    };
  });
  await online(page);
  await expect(header(page).getByText("1 change couldn't be saved")).toBeVisible();
  await page.evaluate(() => {
    localStorage.clear();
    // Survives a move within the app, not a page load.
    document.body.dataset.sameDocument = "yes";
  });
}
const sameDocument = (page: Page) => page.locator("body[data-same-document]");

test("keeps a memory-only change when an ended session sends the tab to sign-in", async ({ page, context }) => {
  const { userId } = await setup(page, "memended");
  await profile(page).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await onlyInMemory(page, userId);

  const cookies = await context.cookies();
  await context.clearCookies();
  await back(page).click();
  await expect(page).toHaveURL("/sign-in");
  await expect(sameDocument(page)).toHaveCount(1);
  expect(await closingWarns(page)).toBe(true);

  await context.addCookies(cookies);
  // The sign-in page has no link back in, so the router is asked directly, as signing in from another tab would leave it.
  await page.evaluate(() => (window as unknown as { next: { router: { push(to: string): void } } }).next.router.push("/profile?signed-in-again"));
  await expect(header(page).getByText("1 change couldn't be saved")).toBeVisible();
  await expect(sameDocument(page)).toHaveCount(1);
});

test("keeps a memory-only change, unseen, while someone else uses the tab", async ({ page, context }) => {
  const first = await setup(page, "memfrom");
  await onlyInMemory(page, first.userId);
  const cookies = await context.cookies();
  const other = await context.newPage();
  await setup(other, "memto");
  await other.close();

  // The next page the server renders is the second person's.
  await profile(page).click();
  await expect(page.getByRole("heading", { name: "memto" })).toBeVisible();
  await expect(header(page).getByText("couldn't be saved")).toHaveCount(0);
  await expect(heard(page, "couldn't be saved")).toHaveCount(0);
  expect(await closingWarns(page)).toBe(true);

  await context.addCookies(cookies);
  await back(page).click();
  await expect(header(page).getByText("1 change couldn't be saved")).toBeVisible();
  await expect(sameDocument(page)).toHaveCount(1);
});

test("sends only the signed-in person's changes from a shared browser", async ({ page }) => {
  const { userId, documentId } = await setup(page, "pair");
  await queue(page, "someone-else", note(documentId, "not mine"));
  await queue(page, userId, note(documentId, "mine"));
  await page.reload();
  await expect(header(page).getByText("Saved", { exact: true })).toBeVisible();
  expect(await saved(userId)).toEqual(["mine"]);
  expect(await queued(page, "someone-else")).toEqual(["not mine"]);
});

test("never sends one person's changes as another after an account switch in another tab", async ({ page, context }) => {
  const first = await setup(page, "switchfrom");
  const other = await context.newPage();
  const second = await setup(other, "switchto");
  await other.close();

  // This tab still shows the first person.
  await queue(page, first.userId, note(first.documentId, "first's"));
  await online(page);
  await expect(header(page).getByText("Signed out.")).toBeVisible();

  await queue(page, second.userId, note(second.documentId, "second's"));
  // The next page the server renders is the second person's.
  await profile(page).click();
  await expect(header(page).getByText("Saved", { exact: true })).toBeVisible();
  expect(await saved(second.userId)).toEqual(["second's"]);
  expect(await saved(first.userId)).toEqual([]);
  expect(await queued(page, first.userId)).toEqual(["first's"]);
});

test("carries a send across the Library and profile", async ({ page }) => {
  const { userId, documentId } = await setup(page, "between");
  await queue(page, userId, note(documentId, "osmosis"));
  const sends = await hold(page);
  await page.reload();
  await expect(header(page).getByText("Saving", { exact: true })).toBeVisible();
  await profile(page).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(header(page).getByText("Saving", { exact: true })).toBeVisible();
  await back(page).click();
  await expect(page.getByRole("button", { name: "New subject" })).toBeVisible();
  expect(sends.held).toHaveLength(1);
  await sends.release();
  await expect(header(page).getByText("Saved", { exact: true })).toBeVisible();
  expect(await saved(userId)).toEqual(["osmosis"]);
});
