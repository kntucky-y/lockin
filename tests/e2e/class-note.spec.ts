import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Route } from "@playwright/test";
import { queued, setup, sql } from "./queue";

const header = (page: Page) => page.getByRole("banner");
const keyword = (page: Page) => page.getByRole("textbox", { name: "New keyword" });
const meaning = (page: Page, term: string) => page.getByRole("textbox", { name: `Meaning of ${term}`, exact: true });
const rows = (page: Page) => page.getByRole("list", { name: "Class keywords" }).getByRole("listitem");
const library = (page: Page) => page.getByRole("link", { name: "Library" });
const savedNow = (page: Page) => expect(header(page).getByText("Saved", { exact: true })).toBeVisible();

async function add(page: Page, ...terms: string[]) {
  await expect(keyword(page)).toBeFocused();
  for (const term of terms) {
    await page.keyboard.type(term);
    await page.keyboard.press("Enter");
  }
}

// A keyword already saved, with its place in the schedule.
async function stored(userId: string, documentId: string, term: string, text: string) {
  await sql()`
    insert into notes (id, owner, document_id, term, meaning, color, step, due_on)
    values (${randomUUID()}, ${userId}, ${documentId}, ${term}, ${text}, 'yellow', ${text ? 3 : 0}, ${text ? "2099-03-05" : null})`;
}

test("takes keywords as fast as typing, and keeps what is written", async ({ page }) => {
  const { documentId } = await setup(page, "keywords");
  await page.getByRole("link", { name: /^Alpha/ }).click();
  await expect(page).toHaveURL(`/d/${documentId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Alpha" })).toBeVisible();

  await add(page, "Dispatcher", "  Preemption  ", "   ");
  await expect(rows(page)).toHaveCount(2);
  await expect(keyword(page)).toBeFocused();
  await expect(keyword(page)).toHaveValue("   ");
  await expect(page.getByText("2 to explain")).toBeVisible();

  await meaning(page, "Dispatcher").fill("Gives the CPU to a process");
  await expect(page.getByText("1 to explain")).toBeVisible();
  // Spaces explain nothing.
  await meaning(page, "Preemption").fill("  ");
  await expect(page.getByText("1 to explain")).toBeVisible();
  await savedNow(page);

  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText("Dispatcher");
  await expect(meaning(page, "Dispatcher")).toHaveValue("Gives the CPU to a process");
  await expect(page.getByText("1 to explain")).toBeVisible();
});

test("brings a deleted keyword back as it was", async ({ page }) => {
  const { userId, documentId } = await setup(page, "undoing");
  await stored(userId, documentId, "Dispatcher", "Gives the CPU to a process");
  await page.goto(`/d/${documentId}`);
  await page.getByRole("button", { name: "Delete Dispatcher" }).click();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Note deleted" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Class keywords" })).toBeFocused();
  await savedNow(page);
  expect(await sql()`select 1 from notes where owner = ${userId}`).toHaveLength(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(meaning(page, "Dispatcher")).toHaveValue("Gives the CPU to a process");
  await expect.poll(() => sql()`select meaning, step, due_on::text as due from notes where owner = ${userId}`).toEqual([
    { meaning: "Gives the CPU to a process", step: 3, due: "2099-03-05" },
  ]);
  // Putting work back isn't new work.
  await expect(page.getByRole("link", { name: "Profile, 0 day streak" })).toBeVisible();
});

test("shows typed code as text", async ({ page }) => {
  const { documentId } = await setup(page, "markup");
  await page.goto(`/d/${documentId}`);
  const code = "<img src=x onerror=alert(1)>";
  await add(page, code);
  await expect(rows(page).getByText(code)).toBeVisible();
  await savedNow(page);
  await page.reload();
  await expect(rows(page).getByText(code)).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);
});

test("keeps what is typed through a dropped connection", async ({ page, context }) => {
  const { userId, documentId } = await setup(page, "dropped");
  await stored(userId, documentId, "Dispatcher", "Old");
  await page.goto(`/d/${documentId}`);
  await context.setOffline(true);
  await add(page, "Preemption");
  await meaning(page, "Dispatcher").fill("New");
  await expect(header(page).getByText("Not saved yet. Retrying")).toBeVisible();
  await context.setOffline(false);
  await savedNow(page);
  await page.reload();
  await expect(meaning(page, "Dispatcher")).toHaveValue("New");
  await expect(meaning(page, "Preemption")).toBeVisible();
});

test("shows the newer unsent text after a reload", async ({ page }) => {
  const { userId, documentId } = await setup(page, "unsent");
  await stored(userId, documentId, "Dispatcher", "Old");
  await page.route("**/api/changes", (route) => route.abort());
  await page.goto(`/d/${documentId}`);
  await meaning(page, "Dispatcher").fill("Newer");
  await page.reload();
  await expect(meaning(page, "Dispatcher")).toHaveValue("Newer");
  expect(await sql()`select meaning from notes where owner = ${userId}`).toEqual([{ meaning: "Old" }]);
});

test("shows what was written after going back and forward", async ({ page }) => {
  const { documentId } = await setup(page, "backagain");
  await page.getByRole("link", { name: /^Alpha/ }).click();
  await add(page, "Dispatcher");
  await meaning(page, "Dispatcher").fill("Gives the CPU to a process");
  await savedNow(page);
  await page.goBack();
  await expect(page.getByText("1 keyword", { exact: true })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(`/d/${documentId}`);
  await expect(meaning(page, "Dispatcher")).toHaveValue("Gives the CPU to a process");
  await library(page).click();
  await expect(page.getByText("1 keyword", { exact: true })).toBeVisible();
});

test("stays in the app when going back with no connection", async ({ page, context }) => {
  await setup(page, "offlineback");
  await page.getByRole("link", { name: /^Alpha/ }).click();
  await expect(keyword(page)).toBeFocused();
  await context.setOffline(true);
  await add(page, "Dispatcher");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "First" })).toBeVisible();
  await expect(header(page).getByText("Not saved yet. Retrying")).toBeVisible();
  // Long enough for a request that fails to have taken the page away.
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { level: 1, name: "First" })).toBeVisible();
  await context.setOffline(false);
  await savedNow(page);
  await expect(page.getByRole("list", { name: "Documents" }).getByRole("link", { name: "1 keyword 1 to explain" })).toBeVisible();

  // The same when everything was saved before the connection went.
  await page.goForward();
  await meaning(page, "Dispatcher").fill("Gives the CPU to a process");
  await savedNow(page);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("lockin:")).length)).toBe(0);
  await context.setOffline(true);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "First" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { level: 1, name: "First" })).toBeVisible();
});

test("opens a new class note, ready to type in", async ({ page }) => {
  const { userId } = await setup(page, "newnote");
  await page.getByRole("button", { name: "New class note" }).click();
  await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
  await add(page, "Dispatcher");
  await savedNow(page);
  expect(await sql()`select d.title like 'Class notes, %' as named from notes n join documents d on d.id = n.document_id where n.owner = ${userId}`).toEqual([
    { named: true },
  ]);
});

test("returns to the note's own subject", async ({ page }) => {
  const { userId } = await setup(page, "ownsubject");
  const [second] = await sql()`insert into subjects (owner, name, hue, strength, created_at) values (${userId}, 'Second', 12, 34, now() + interval '1 second') returning id`;
  const [doc] = await sql()`insert into documents (owner, subject_id, title) values (${userId}, ${second!.id}, 'Beta') returning id`;
  await page.goto(`/d/${doc!.id}`);
  // The waiting screen has a Library link too, which can't know the subject yet.
  await expect(page.getByRole("heading", { level: 1, name: "Beta" })).toBeVisible();
  await library(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Second" })).toBeVisible();
});

test("lights the flame with the day's first saved note", async ({ page }) => {
  const { documentId } = await setup(page, "firstnote");
  await page.goto(`/d/${documentId}`);
  const bar = page.getByRole("link", { name: /^Profile/ });
  await expect(page.getByRole("link", { name: "Profile, 0 day streak" })).toBeVisible();
  // Not until it is really saved.
  const held: Route[] = [];
  await page.route("**/api/changes", (route) => void held.push(route));
  await add(page, "Dispatcher");
  await expect.poll(() => held.length).toBe(1);
  await expect(bar.locator(".flame-fill")).toHaveCount(0);
  await held[0]!.continue();
  await expect(page.getByRole("link", { name: "Profile, 1 day streak" })).toBeVisible();
  await expect(bar.locator(".flame-ring")).toHaveCSS("animation-name", "flame-ring");
});

test("says so when the note is gone, or was never this person's", async ({ page }) => {
  const db = sql();
  const other = `test-stranger-${randomUUID()}`;
  const [subject] = await db`insert into subjects (owner, name, hue, strength) values (${other}, 'Their subject', 12, 34) returning id`;
  const [theirs] = await db`insert into documents (owner, subject_id, title) values (${other}, ${subject!.id}, 'Their lecture') returning id`;
  try {
    const { userId, documentId } = await setup(page, "gonenote");
    for (const id of [theirs!.id, "not-an-id", randomUUID()]) {
      await page.goto(`/d/${id}`);
      await expect(page.getByText("This document was deleted.")).toBeVisible();
      await expect(page.getByText("Their lecture")).toHaveCount(0);
    }
    // Deleted elsewhere while it is open: what is typed isn't lost without a word.
    await page.goto(`/d/${documentId}`);
    await db`delete from documents where owner = ${userId}`;
    await add(page, "Dispatcher");
    await expect(header(page).getByText("1 change couldn't be saved")).toBeVisible();
    await expect(header(page).getByRole("button", { name: "Copy text" })).toBeVisible();
    expect(await queued(page, userId)).toEqual(["Dispatcher"]);
  } finally {
    await db`delete from subjects where owner = ${other}`;
  }
});

test("shows the note's own waiting screen", async ({ page }) => {
  await setup(page, "noteload");
  const held: Route[] = [];
  await page.route("**/d/**", (route) => {
    const headers = route.request().headers();
    const ahead = headers["next-router-prefetch"] || headers["next-router-segment-prefetch"];
    return ahead ? route.continue() : void held.push(route);
  });
  const fetched = page.waitForResponse((response) => response.url().includes("/d/"));
  await page.reload();
  await fetched;
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: /^Alpha/ }).click();
  await expect(page.getByText("Loading your note")).toBeAttached();
  await expect(page.getByText("Loading your library")).toHaveCount(0);
  await expect(library(page)).toBeVisible();
  for (const route of held) await route.continue();
  await expect(keyword(page)).toBeFocused();
});

test("works on a phone, where a keyword's delete button shows while it is edited", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { userId, documentId } = await setup(page, "phonenote");
  await stored(userId, documentId, "x".repeat(200), "");
  await stored(userId, documentId, "Preemption", "");
  await page.goto(`/d/${documentId}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const remove = page.getByRole("button", { name: "Delete Preemption" });
  await expect(remove).toBeHidden();
  await meaning(page, "Preemption").click();
  const before = await meaning(page, "Preemption").boundingBox();
  await expect(remove).toBeVisible();
  const box = (await remove.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  expect(await meaning(page, "Preemption").boundingBox()).toEqual(before);
  await remove.click();
  await expect(rows(page)).toHaveCount(1);
  // The message doesn't take clicks meant for what is beside it.
  const toast = (await page.getByRole("button", { name: "Undo" }).boundingBox())!;
  expect(await page.evaluate(([x, y]) => !document.elementFromPoint(x!, y!)?.closest('[role="status"]'), [20, toast.y + toast.height / 2])).toBe(true);
});
