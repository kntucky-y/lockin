import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";
import { marks, openPdf, reader } from "./pdf";
import { sql } from "./queue";

const tour = (page: Page) => page.locator("dialog.tour[open]");
const title = (page: Page) => tour(page).getByRole("heading");
const lines = [["The convoy effect", "One slow process holds up the rest."], ["Page two"]];

/** Goes through a part from its first step, checking each one points at something on the screen. */
async function walk(page: Page, titles: string[], { pointless = [] as string[] } = {}) {
  for (const [index, each] of titles.entries()) {
    await expect(title(page)).toHaveText(each);
    await expect(tour(page).getByText(`${index + 1} of ${titles.length}`)).toBeVisible();
    await expect(tour(page).locator("path")).toHaveCount(pointless.includes(each) ? 0 : 1);
    await expect(tour(page).locator("[data-card]")).toBeInViewport({ ratio: 1 });
    await tour(page).getByRole("button", { name: index === titles.length - 1 ? "Done" : "Next" }).click();
  }
  await expect(tour(page)).toHaveCount(0);
}

const quiet = async (page: Page) => {
  await page.waitForTimeout(1500);
  await expect(tour(page)).toHaveCount(0);
};

const library = ["Your subjects", "Pick up where you stopped", "Bring in a PDF", "No PDF? Start a class note", "Change things later", "Find any note", "Light or dark"];
const reading = ["Highlight what matters", "Look up a word", "Mark every page", "Zoom in and out", "Box a diagram", "Your notes", "Sum up each page", "Test yourself", "Take it on paper", "Lock in for a while", "Keywords from class"];

test("shows a new person around the Library, once", async ({ page }) => {
  await signInAs(page, "newcomer", { tour: true });
  await page.goto("/");
  await expect(title(page)).toHaveText("Welcome to Lockin");
  await page.keyboard.press("Enter");
  await expect(tour(page)).toHaveCount(0);
  await page.getByLabel("Name").fill("Operating systems");
  await page.keyboard.press("Enter");

  await expect(title(page)).toHaveText(library[0]!);
  await expect(tour(page).getByRole("button", { name: "Back" })).toHaveCount(0);
  await tour(page).getByRole("button", { name: "Next" }).click();
  await tour(page).getByRole("button", { name: "Back" }).click();
  await walk(page, library);
  await page.reload();
  await quiet(page);
});

test("shows the reading screen with the first PDF, and Esc ends the whole tour", async ({ page }) => {
  const { userId } = await openPdf(page, "newreader", lines, { tour: true });
  await expect(title(page)).toHaveText(reading[0]!);
  // The reader's own keys must not act from inside the tour.
  await page.keyboard.press("g");
  await walk(page, reading);
  await expect(reader(page)).toBeFocused();
  expect(await marks(userId)).toEqual([]);

  await page.goto("/");
  await expect(title(page)).toHaveText(library[0]!);
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  await page.goto("/profile");
  await quiet(page);
});

test("fits a phone, pointing at the Notes tab for what is behind it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await openPdf(page, "newphone", lines, { tour: true });
  await walk(page, reading);
  await page.goto("/");
  await walk(page, library);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("explains the profile, and plays again from there", async ({ page }) => {
  await signInAs(page, "newprofile", { tour: true });
  await page.goto("/profile");
  await walk(page, ["A flame for every day", "How far you are", "Everything saves by itself", "Signing out", "See this again"], { pointless: ["Everything saves by itself"] });
  await page.getByRole("button", { name: "Show me around" }).click();
  await expect(page).toHaveURL("/");
  await expect(title(page)).toHaveText("Welcome to Lockin");
  await tour(page).getByRole("button", { name: "Skip" }).click();
  await page.goto("/profile");
  await quiet(page);
});

test("leaves someone who has studied for days alone", async ({ page }) => {
  const { userId } = await signInAs(page, "regular", { tour: true });
  await sql()`insert into study_days (owner, day) select ${userId}, current_date - n from generate_series(0, 2) n`;
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New subject" })).toBeVisible();
  await quiet(page);
});
