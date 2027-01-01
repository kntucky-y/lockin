import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { openPdf } from "./pdf";
import { setup, sql } from "./queue";

const hide = (page: Page) => page.getByRole("button", { name: "Hide meanings" });
const showAll = (page: Page) => page.getByRole("button", { name: "Show all" });
const cover = (page: Page, term: string) => page.getByRole("button", { name: `Show meaning of ${term}`, exact: true });
const covers = (page: Page) => page.getByRole("button", { name: /^Show meaning of/ });
const meaning = (page: Page, term: string) => page.getByRole("textbox", { name: `Meaning of ${term}`, exact: true });

/** Everything someone could read on the screen, by eye or with a screen reader. */
const readable = (page: Page) =>
  page.locator("main").evaluate((main: HTMLElement) =>
    [main.innerText, ...[...main.querySelectorAll("textarea")].map((field) => field.value), ...[...main.querySelectorAll("*")].flatMap((each) => [...each.attributes].map((attribute) => attribute.value))].join("\n"),
  );

async function addNotes(userId: string, documentId: string, ...notes: [term: string, meaning: string, page: number | null][]) {
  for (const [index, [term, text, page]] of notes.entries()) {
    const rects = page && JSON.stringify([{ x: 0.12, y: 0.07, w: 0.3, h: 0.02 }]);
    await sql()`
      insert into notes (id, owner, document_id, term, meaning, color, page, rects, created_at)
      values (${randomUUID()}, ${userId}, ${documentId}, ${term}, ${text}, 'blue', ${page}, ${rects}::jsonb, now() + ${index} * interval '1 second')`;
  }
}

test("covers every written meaning, and shows them one at a time", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "hider", 3);
  // Nothing is written yet, so there is nothing to hide.
  await expect(page.getByRole("heading", { name: "Class keywords" })).toBeVisible();
  await expect(hide(page)).toHaveCount(0);

  await addNotes(userId, documentId, ["starvation", "Never getting a turn.", 1], ["aging", "Waiting raises the priority.", 1], ["quantum", "", 1], ["dispatcher", "Hands over the CPU.", null], ["preemption", "", null]);
  await page.reload();
  await expect(meaning(page, "starvation")).toHaveValue("Never getting a turn.");
  await hide(page).click();
  // The same button brings them back, so the keyboard stays where it is.
  await expect(showAll(page)).toBeFocused();
  await expect(hide(page)).toHaveCount(0);
  await expect(covers(page)).toHaveCount(3);
  const hidden = await readable(page);
  for (const text of ["Never getting", "Waiting raises", "Hands over"]) expect(hidden).not.toContain(text);
  // Nothing written yet, so they stay open to write in.
  await expect(meaning(page, "quantum")).toBeVisible();
  await expect(meaning(page, "preemption")).toBeVisible();

  await cover(page, "aging").focus();
  await page.keyboard.press("Enter");
  await expect(meaning(page, "aging")).toBeFocused();
  await expect(meaning(page, "aging")).toHaveValue("Waiting raises the priority.");
  await expect(covers(page)).toHaveCount(2);
  await cover(page, "dispatcher").click();
  await expect(meaning(page, "dispatcher")).toBeFocused();
  await expect(covers(page)).toHaveCount(1);

  await showAll(page).click();
  await expect(covers(page)).toHaveCount(0);
  await expect(meaning(page, "starvation")).toHaveValue("Never getting a turn.");
  await expect(hide(page)).toBeFocused();

  // Showing the last one by hand is the same as showing all.
  await hide(page).click();
  for (const term of ["starvation", "aging", "dispatcher"]) await cover(page, term).click();
  await expect(hide(page)).toBeVisible();

  await hide(page).click();
  await page.reload();
  await expect(meaning(page, "starvation")).toBeVisible();
  await expect(covers(page)).toHaveCount(0);

  // A search result is opened to read its meaning.
  await hide(page).click();
  await page.getByRole("link", { name: "Library" }).click();
  await page.getByRole("searchbox", { name: "Search your notes" }).fill("starvation");
  await page.getByRole("list", { name: "Notes found" }).getByRole("link").click();
  await expect(meaning(page, "starvation")).toBeFocused();
});

test("leaves what is being written open, and keeps what it covers", async ({ page }) => {
  const { userId, documentId } = await setup(page, "hidewriter");
  await addNotes(userId, documentId, ["Dispatcher", "Hands over the CPU.", null], ["Quantum", "", null]);
  await page.goto(`/d/${documentId}`);
  await hide(page).click();
  await expect(covers(page)).toHaveCount(1);

  await meaning(page, "Quantum").pressSequentially("A slice of time");
  await expect(meaning(page, "Quantum")).toHaveValue("A slice of time");
  await expect(meaning(page, "Quantum")).toBeFocused();
  await page.getByRole("textbox", { name: "New keyword" }).fill("Aging");
  await page.keyboard.press("Enter");
  await meaning(page, "Aging").pressSequentially("Raises priority");
  await expect(meaning(page, "Aging")).toHaveValue("Raises priority");
  await expect(covers(page)).toHaveCount(1);
  await expect(page.getByRole("banner").getByText("Saved", { exact: true })).toBeVisible();

  // Covering is only for the eyes: nothing of it is saved.
  const rows = await sql()`select term, meaning from notes where owner = ${userId} order by term`;
  expect(rows.map((row) => `${row.term}: ${row.meaning}`)).toEqual(["Aging: Raises priority", "Dispatcher: Hands over the CPU.", "Quantum: A slice of time"]);
});

test("a covered highlight can still have its words changed from the keyboard", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "hideeditor", 1);
  await addNotes(userId, documentId, ["starvation", "Never getting a turn.", 1]);
  await page.reload();
  await hide(page).click();
  await page.getByRole("button", { name: "Edit starvation" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Highlighted text" }).fill("Starving");
  await page.keyboard.press("Enter");
  await expect(cover(page, "Starving")).toBeFocused();
});
