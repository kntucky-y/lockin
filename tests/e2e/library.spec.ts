import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

const GONE = "This was deleted. Refresh to see the latest.";

const dialog = (page: Page) => page.locator("dialog[open]");
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const subjects = (page: Page) => page.getByRole("navigation", { name: "Subjects" });
const documents = (page: Page) => page.getByRole("list", { name: "Documents" });

async function addSubject(page: Page, name: string) {
  await page.getByRole("button", { name: "New subject" }).click();
  await dialog(page).getByLabel("Name").fill(name);
  await dialog(page).getByRole("button", { name: "Add subject" }).click();
  await expect(heading(page, name)).toBeVisible();
}

async function choose(page: Page, menu: string, item: string) {
  await page.getByRole("button", { name: menu }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

const sql = () => neon(process.env.DATABASE_URL_OWNER ?? "");

test("keeps subjects and class notes", async ({ page }) => {
  await signInAs(page, "shelf");
  await page.goto("/");
  await expect(heading(page, "Add your first subject")).toBeVisible();

  await page.getByRole("button", { name: "New subject" }).click();
  await dialog(page).getByRole("button", { name: "Add subject" }).click();
  await expect(dialog(page).getByText("Type a name.")).toBeVisible();
  await expect(dialog(page).getByLabel("Name")).toHaveAttribute("aria-invalid", "true");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();

  await addSubject(page, "Operating systems");
  await expect(page.getByText("No exam date yet")).toBeVisible();
  await expect(page.getByText("Nothing here yet.", { exact: false })).toBeVisible();

  await choose(page, "Options for Operating systems", "Edit subject");
  await expect(dialog(page).getByLabel("Name")).toHaveValue("Operating systems");
  await dialog(page).getByLabel("Name").fill("Systems");
  await dialog(page).getByRole("radio", { name: "Pink" }).check();
  await dialog(page).getByLabel("Exam date").fill("2099-03-05");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(heading(page, "Systems")).toBeVisible();
  await expect(page.getByText(/^Exam in \d+ days, 5 March$/)).toBeVisible();

  await addSubject(page, "History");
  await subjects(page).getByRole("link", { name: "Systems" }).click();
  await expect(heading(page, "Systems")).toBeVisible();

  await page.getByRole("button", { name: "New class note" }).click();
  const title = await page.evaluate(() => `Class notes, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(new Date())}`);
  await expect(documents(page).getByRole("link", { name: title })).toBeVisible();
  await expect(documents(page).getByText("0 keywords")).toBeVisible();

  await choose(page, `Options for ${title}`, "Rename");
  await dialog(page).getByLabel("Title").fill("Scheduling lecture");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(documents(page).getByRole("link", { name: "Scheduling lecture" })).toBeVisible();

  await choose(page, "Options for Scheduling lecture", "Move to History");
  await expect(page.getByRole("status").filter({ hasText: "Moved to History" })).toBeVisible();
  await expect(documents(page)).toHaveCount(0);

  await page.reload();
  await expect(heading(page, "Systems")).toBeVisible();
  await expect(page.getByText(/5 March$/)).toBeVisible();
  await expect(subjects(page).getByRole("link", { name: "Systems" })).toHaveAttribute("aria-current", "page");
  await subjects(page).getByRole("link", { name: "History" }).click();
  await expect(documents(page).getByRole("link", { name: "Scheduling lecture" })).toBeVisible();
});

test("creates one thing for a double click or a double submit", async ({ page }) => {
  const { userId } = await signInAs(page, "twice");
  await page.goto("/");

  await page.getByRole("button", { name: "New subject" }).click();
  await dialog(page).getByLabel("Name").fill("Once");
  await dialog(page)
    .locator("form")
    .evaluate((form: HTMLFormElement) => {
      form.requestSubmit();
      form.requestSubmit();
    });
  await expect(heading(page, "Once")).toBeVisible();

  await page.getByRole("button", { name: "New subject" }).click();
  await dialog(page).getByLabel("Name").fill("Twice");
  await dialog(page).getByRole("button", { name: "Add subject" }).dblclick();
  await expect(heading(page, "Twice")).toBeVisible();

  await page.getByRole("button", { name: "New class note" }).dblclick();
  await expect(documents(page).getByRole("listitem")).toHaveCount(1);
  // Anything still on its way would land by now.
  await page.waitForLoadState("networkidle");

  const [count] = await sql()`
    select (select count(*)::int from subjects where owner = ${userId}) as subjects,
      (select count(*)::int from documents where owner = ${userId}) as documents`;
  expect(count).toEqual({ subjects: 2, documents: 1 });
});

test("shows nothing of another person's subject", async ({ page }) => {
  const db = sql();
  const other = `test-stranger-${crypto.randomUUID()}`;
  const [theirs] = await db`insert into subjects (owner, name, color) values (${other}, 'Their subject', 'pink') returning id`;
  try {
    await db`insert into documents (owner, subject_id, title) values (${other}, ${theirs!.id}, 'Their lecture')`;
    const { userId } = await signInAs(page, "stranger");
    await db`insert into subjects (owner, name, color) values (${userId}, 'My subject', 'blue')`;

    for (const s of [String(theirs!.id), "not-an-id", `${theirs!.id}&s=${theirs!.id}`]) {
      await page.goto(`/?s=${s}`);
      await expect(heading(page, "My subject")).toBeVisible();
      await expect(page.getByText(/Their (subject|lecture)/)).toHaveCount(0);
    }

    // A subject deleted on another device answers the same way as one that was never this person's.
    await db`delete from subjects where owner = ${userId}`;
    await page.getByRole("button", { name: "New class note" }).click();
    await expect(page.getByRole("status").filter({ hasText: GONE })).toBeVisible();
  } finally {
    await db`delete from subjects where owner = ${other}`;
  }
});

test("works the menu from the keyboard", async ({ page }) => {
  await signInAs(page, "menu");
  await page.goto("/");
  await addSubject(page, "First");
  await addSubject(page, "Second");
  await addSubject(page, "Third");
  await page.getByRole("button", { name: "New class note" }).click();

  const button = page.getByRole("button", { name: /^Options for Class notes/ });
  const menu = page.getByRole("menu");
  const item = (name: string) => page.getByRole("menuitem", { name });

  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(item("Rename")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item("Move to First")).toBeFocused();
  await page.keyboard.press("End");
  await expect(item("Move to Second")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item("Rename")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(item("Move to Second")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(item("Rename")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  await page.keyboard.press("ArrowUp");
  await expect(item("Move to Second")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu).toBeHidden();

  await button.click();
  await expect(menu).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(menu).toBeHidden();

  // The menu sits beside its button, and a dialog it opens gives focus back to it.
  await button.click();
  const [from, to] = [await button.boundingBox(), await menu.boundingBox()];
  expect(Math.abs(to!.x + to!.width - (from!.x + from!.width))).toBeLessThan(2);
  expect(Math.abs(to!.y - (from!.y + from!.height))).toBeLessThan(8);
  await item("Rename").click();
  await expect(dialog(page).getByLabel("Title")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(button).toBeFocused();
});

test("reopens a dialog the browser closed by itself", async ({ page }) => {
  await signInAs(page, "dialog");
  await page.goto("/");
  const open = page.getByRole("button", { name: "New subject" });
  await open.click();
  await expect(dialog(page)).toBeVisible();
  // What a browser does on a repeated Escape: the element closes without asking.
  await dialog(page).evaluate((element: HTMLDialogElement) => element.close());
  await expect(dialog(page)).toHaveCount(0);
  await open.click();
  await expect(dialog(page)).toBeVisible();
});

test("fits a phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signInAs(page, "phone");
  await page.goto("/");
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await fits();
  await addSubject(page, "Anunbrokensubjectnamethatisexactlysixtycharacterslongxxxxxx");
  await addSubject(page, "Philippine history and government");
  await page.getByRole("button", { name: "New class note" }).click();
  await choose(page, (await page.getByRole("button", { name: /^Options for Class notes/ }).getAttribute("aria-label"))!, "Rename");
  await dialog(page).getByLabel("Title").fill("x".repeat(120));
  await fits();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(documents(page).getByRole("link", { name: "x".repeat(120) })).toBeVisible();
  await fits();
  await page.getByRole("button", { name: /^Options for x/ }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await fits();
});
