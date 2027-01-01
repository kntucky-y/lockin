import { expect, test, type Page, type Route } from "@playwright/test";
import { openPdf, strip } from "./pdf";
import { sql } from "./queue";

const field = (page: Page) => page.getByRole("searchbox", { name: "Search your notes" });
const results = (page: Page) => page.getByRole("list", { name: "Notes found" });

async function addNotes(userId: string, documentId: string, ...notes: [term: string, meaning: string, page: number | null][]) {
  for (const [term, meaning, page] of notes) {
    const rects = page && JSON.stringify([{ x: 0.12, y: 0.07, w: 0.3, h: 0.02 }]);
    await sql()`insert into notes (id, owner, document_id, term, meaning, color, page, rects) values (gen_random_uuid(), ${userId}, ${documentId}, ${term}, ${meaning}, 'blue', ${page}, ${rects}::jsonb)`;
  }
}

test("finds a note and opens it at its page", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "seeker", 24);
  await addNotes(userId, documentId, ["starvation", "Never getting a turn.", 15], ["Convoy effect", "Short jobs stuck behind a long one.", null]);
  await page.goto("/");
  await field(page).fill("TURN");
  await expect(page.getByRole("heading", { level: 1, name: "1 note found" })).toBeVisible();
  await expect(results(page).getByRole("link")).toContainText(["starvation"]);
  // Nothing typed goes into the address.
  expect(new URL(page.url()).search).toBe("");

  await results(page).getByRole("link").click();
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 15, not marked");
  await expect(page.locator('[data-page="15"] [data-highlight]')).toBeInViewport();
  await expect(page.getByLabel("Meaning of starvation")).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`/d/${documentId}$`));

  // A phone opens on the note, with its page ready beside it.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await field(page).fill("starv");
  await results(page).getByRole("link").click();
  await expect(page.getByLabel("Meaning of starvation")).toBeVisible();
  await page.getByRole("button", { name: "PDF", exact: true }).click();
  await expect(page.locator('[data-page="15"] [data-highlight]')).toBeInViewport();

  await page.goto("/");
  await field(page).fill("convoy");
  await results(page).getByRole("link").click();
  await expect(page.getByLabel("Meaning of Convoy effect")).toBeFocused();
  await expect(page.getByLabel("Meaning of Convoy effect")).toBeInViewport();
});

test("says when nothing matches, and puts the Library back", async ({ page }) => {
  const { userId, documentId } = await openPdf(page, "finder", 3);
  await addNotes(userId, documentId, ["starvation", "", null], ["aging", "Ends starvation.", null]);
  await page.goto("/");
  const shelf = page.getByRole("heading", { level: 1, name: "First" });
  await field(page).fill("zebra");
  await expect(page.getByText("No note has that word. Try a shorter one.")).toBeVisible();
  await expect(shelf).toHaveCount(0);
  await field(page).press("Escape");
  await expect(shelf).toBeVisible();

  await field(page).fill("starvation");
  await expect(page.getByRole("heading", { level: 1, name: "2 notes found" })).toBeVisible();
  await expect(results(page)).toContainText("Not explained yet");
  await page.getByRole("navigation", { name: "Subjects" }).getByRole("link", { name: "First" }).click();
  await expect(shelf).toBeVisible();
  await expect(field(page)).toHaveValue("");

  // An answer that comes after the field has moved on is dropped.
  const held: Route[] = [];
  await page.route("**/*", (route) => (route.request().headers()["next-action"] ? void held.push(route) : route.fallback()));
  await field(page).fill("aging");
  await expect.poll(() => held.length).toBe(1);
  await field(page).fill("zebra");
  await held.shift()!.continue();
  await expect.poll(() => held.length).toBe(1);
  await expect(page.getByRole("heading", { level: 1, name: "Searching" })).toBeVisible();
  await expect(results(page)).toHaveCount(0);
  await held.shift()!.continue();
  await expect(page.getByText("No note has that word. Try a shorter one.")).toBeVisible();

  await field(page).fill("agin");
  await expect.poll(() => held.length).toBe(1);
  await held.shift()!.abort();
  await expect(page.getByText("Check your connection, then change a letter to try again.")).toBeVisible();
});
