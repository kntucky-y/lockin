import { neon } from "@neondatabase/serverless";
import { expect, test, type Page, type Route } from "@playwright/test";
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
  // The heading can arrive before the address does, and a later address change redraws the page.
  await expect(page).toHaveURL(/\?s=/);
}

// A new class note opens, so this comes back to its subject. Until it has, the Library link leads to the first one.
async function addClassNote(page: Page) {
  await page.getByRole("button", { name: "New class note" }).click();
  await expect(page).toHaveURL(/\/d\//);
  await expect(page.getByLabel("New keyword")).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.getByRole("button", { name: "New class note" })).toBeVisible();
}

async function choose(page: Page, menu: string, item: string) {
  await page.getByRole("button", { name: menu }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

// Keeps every server action waiting until the test lets it go.
async function holdActions(page: Page) {
  const held: Route[] = [];
  await page.route("**/*", (route) => (route.request().headers()["next-action"] ? void held.push(route) : route.fallback()));
  const next = async () => {
    await expect.poll(() => held.length).toBeGreaterThan(0);
    return held.shift()!;
  };
  return { next, waiting: () => held.length };
}

const sql = () => neon(process.env.DATABASE_URL_OWNER ?? "");

test("keeps subjects and class notes", async ({ page }) => {
  await signInAs(page, "shelf");
  await page.goto("/");
  await expect(heading(page, "Add your first subject")).toBeVisible();

  await page.getByRole("button", { name: "New subject" }).click();
  // The empty Library centres its text, which the dialog must not pick up.
  await expect(dialog(page)).toHaveCSS("text-align", "left");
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
  await dialog(page).getByRole("slider", { name: "Hue" }).press("ArrowRight");
  await dialog(page).getByLabel("Exam date").fill("2099-03-05");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(heading(page, "Systems")).toBeVisible();
  await expect(page.getByText(/^Exam on \w+ 5 March\.$/)).toBeVisible();

  await addSubject(page, "History");
  await subjects(page).getByRole("link", { name: "Systems" }).click();
  await expect(heading(page, "Systems")).toBeVisible();

  await addClassNote(page);
  const title = await page.evaluate(() => `Class notes, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(new Date())}`);
  await expect(documents(page).getByRole("link", { name: title })).toBeVisible();
  await expect(documents(page).getByText("No keywords yet")).toBeVisible();

  await choose(page, `Options for ${title}`, "Rename");
  await dialog(page).getByLabel("Title").fill("Scheduling lecture");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(documents(page).getByRole("link", { name: "Scheduling lecture" })).toBeVisible();

  await choose(page, "Options for Scheduling lecture", "Move to History");
  await expect(page.getByRole("status").filter({ hasText: "Moved to History" })).toBeVisible();
  await expect(documents(page)).toHaveCount(0);

  await page.reload();
  await expect(heading(page, "Systems")).toBeVisible();
  await expect(page.getByText(/5 March\.$/)).toBeVisible();
  await expect(subjects(page).getByRole("link", { name: "Systems" })).toHaveAttribute("aria-current", "page");
  await choose(page, "Options for Systems", "Edit subject");
  await expect(dialog(page).getByRole("slider", { name: "Hue" })).toHaveValue("252");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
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
  await expect(page).toHaveURL(/\/d\//);
  await expect(page.getByLabel("New keyword")).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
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
  const [theirs] = await db`insert into subjects (owner, name, hue, strength) values (${other}, 'Their subject', 12, 34) returning id`;
  try {
    await db`insert into documents (owner, subject_id, title) values (${other}, ${theirs!.id}, 'Their lecture')`;
    const { userId } = await signInAs(page, "stranger");
    await db`insert into subjects (owner, name, hue, strength) values (${userId}, 'My subject', 247, 30)`;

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
  await addClassNote(page);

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
  await expect(item("Delete")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item("Rename")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(item("Delete")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(item("Rename")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  await page.keyboard.press("ArrowUp");
  await expect(item("Delete")).toBeFocused();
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
  // Under it, or over it where there is no room under it.
  expect(Math.min(Math.abs(to!.y - (from!.y + from!.height)), Math.abs(to!.y + to!.height - from!.y))).toBeLessThan(8);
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
  await addClassNote(page);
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

test("keeps a saving dialog open, and a late answer off a newer one", async ({ page }) => {
  await signInAs(page, "late");
  await page.goto("/");
  await addSubject(page, "First");
  const actions = await holdActions(page);
  const open = page.getByRole("button", { name: "New subject" });
  const name = dialog(page).getByLabel("Name");

  const before = page.url();
  await open.click();
  await name.fill("Held");
  await name.press("Enter");
  const held = await actions.next();
  await expect(dialog(page).getByRole("button", { name: "Cancel" })).toBeDisabled();
  await page.mouse.click(5, 5);
  await page.keyboard.press("Escape");
  // The exit animation would have finished by now.
  await page.waitForTimeout(600);
  await expect(dialog(page)).toBeVisible();

  // A browser can still close it, and the next opening is a new form.
  await dialog(page).evaluate((element: HTMLDialogElement) => element.close());
  await expect(dialog(page)).toHaveCount(0);
  await open.click();
  await name.fill("Still typing");
  await held.continue();
  await expect(page.locator("nav a", { hasText: "Held" })).toBeVisible();
  await page.waitForTimeout(600);
  await expect(name).toHaveValue("Still typing");
  await expect(page).toHaveURL(before);
});

test("reports a save that failed after its dialog was closed", async ({ page }) => {
  await signInAs(page, "lost");
  await page.goto("/");
  await addSubject(page, "First");
  const actions = await holdActions(page);

  await page.getByRole("button", { name: "New subject" }).click();
  await dialog(page).getByLabel("Name").fill("Held");
  await dialog(page).getByLabel("Name").press("Enter");
  const held = await actions.next();
  await dialog(page).evaluate((element: HTMLDialogElement) => element.close());
  await held.abort();
  await expect(page.getByRole("status").filter({ hasText: "Not saved. Lockin couldn't save that." })).toBeVisible();
});

test("moves two documents at once, and leaves focus where it is", async ({ page }) => {
  const { userId } = await signInAs(page, "moves");
  const db = sql();
  const [from] = await db`insert into subjects (owner, name, hue, strength) values (${userId}, 'From', 247, 30) returning id`;
  await db`insert into subjects (owner, name, hue, strength, created_at) values (${userId}, 'To', 12, 34, now() + interval '1 second')`;
  for (const [index, title] of ["Alpha", "Beta", "Gamma"].entries()) {
    await db`insert into documents (owner, subject_id, title, created_at) values (${userId}, ${from!.id}, ${title}, now() + ${index} * interval '1 second')`;
  }
  await page.goto("/");
  const row = (title: string) => documents(page).getByRole("listitem").filter({ hasText: title });
  const button = (title: string) => page.getByRole("button", { name: `Options for ${title}` });
  const actions = await holdActions(page);

  // Another row's menu is open when the first answer arrives.
  await choose(page, "Options for Alpha", "Move to To");
  await expect(row("Alpha")).toHaveAttribute("aria-busy", "true");
  await expect(row("Alpha")).toContainText("Moving to To");
  await button("Alpha").click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Move to To" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await button("Beta").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  await (await actions.next()).continue();
  await expect(row("Alpha")).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  await page.keyboard.press("Escape");

  await choose(page, "Options for Beta", "Move to To");
  await choose(page, "Options for Gamma", "Move to To");
  await expect(row("Beta")).toHaveAttribute("aria-busy", "true");
  await expect(row("Gamma")).toHaveAttribute("aria-busy", "true");
  await (await actions.next()).continue();
  await (await actions.next()).continue();
  await expect(documents(page)).toHaveCount(0);
  expect(actions.waiting()).toBe(0);
  // Focus was on Gamma's button, which left with its row.
  await expect(page.getByRole("button", { name: "Import PDF" })).toBeFocused();
});

test("keeps the moved message on a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { userId } = await signInAs(page, "longname");
  const db = sql();
  const long = "x".repeat(60);
  const [from] = await db`insert into subjects (owner, name, hue, strength) values (${userId}, 'From', 247, 30) returning id`;
  await db`insert into subjects (owner, name, hue, strength, created_at) values (${userId}, ${long}, 12, 34, now() + interval '1 second')`;
  await db`insert into documents (owner, subject_id, title) values (${userId}, ${from!.id}, 'Alpha')`;
  await page.goto("/");
  await choose(page, "Options for Alpha", `Move to ${long}`);
  const message = page.getByRole("status").getByText(`Moved to ${long}`);
  await expect(message).toBeVisible();
  const box = (await message.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
});

test("loads in the shape of what arrives", async ({ page, browser }) => {
  const { userId } = await signInAs(page, "waiting");
  const db = sql();
  const [subject] = await db`insert into subjects (owner, name, hue, strength) values (${userId}, 'Made-up', 247, 30) returning id`;
  for (const title of ["Alpha", "Beta", "Gamma"]) {
    await db`insert into documents (owner, subject_id, title) values (${userId}, ${subject!.id}, ${title})`;
  }
  // Without scripts the streamed page never swaps in, which leaves the loading screen up.
  const still = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() });
  const waiting = await still.newPage();

  for (const width of [375, 1440]) {
    const open = async (on: Page) => {
      await on.setViewportSize({ width, height: 900 });
      await on.emulateMedia({ reducedMotion: "reduce" });
      await on.goto("/");
      const rows = on.locator("section .divide-y:visible > *");
      await expect(rows).toHaveCount(3);
      return () => rows.evaluateAll((all) => all.map((each) => [Math.round(each.getBoundingClientRect().top), Math.round(each.getBoundingClientRect().height)]));
    };
    const [shape, arrived] = [await open(waiting), await open(page)];
    const expected = await shape();
    // Not the waiting rows, which this page shows first too. The real ones then rise into place.
    await expect(documents(page)).toBeVisible();
    await expect.poll(arrived).toEqual(expected);
  }
  await still.close();
});

const slider = (page: Page, name: "Hue" | "Strength") => dialog(page).getByRole("slider", { name });
const pad = (page: Page) => dialog(page).getByTestId("colour-pad");
const saved = (userId: string) => sql()`select name, hue, strength from subjects where owner = ${userId} order by created_at`;
// The opening animation scales the dialog, and the pad with it.
const settled = (page: Page) => dialog(page).evaluate((element) => Promise.all(element.getAnimations().map((each) => each.finished)));
const values = async (page: Page) => [Number(await slider(page, "Hue").inputValue()), Number(await slider(page, "Strength").inputValue())];

test("picks a colour by dragging on the pad", async ({ page }) => {
  const { userId } = await signInAs(page, "drag");
  await page.goto("/");
  await page.getByRole("button", { name: "New subject" }).click();
  await expect(slider(page, "Hue")).toHaveValue("247");
  await expect(slider(page, "Strength")).toHaveValue("50");
  await dialog(page).getByLabel("Name").fill("Dragged");
  await expect(dialog(page).getByText("Dragged", { exact: true })).toHaveCount(2);

  await settled(page);
  const box = (await pad(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // A drag that leaves the pad, and the dialog, holds the nearest edge and closes nothing.
  await page.mouse.move(5, 5, { steps: 5 });
  expect(await values(page)).toEqual([0, 100]);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.25, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(box.x, box.y);
  const picked = await values(page);
  expect(Math.abs(picked[0]! - 180)).toBeLessThanOrEqual(2);
  expect(Math.abs(picked[1]! - 75)).toBeLessThanOrEqual(2);
  await expect(slider(page, "Hue")).toHaveAttribute("aria-valuetext", `Teal, ${picked[0]} degrees`);
  await expect(slider(page, "Strength")).toHaveAttribute("aria-valuetext", `${picked[1]}%`);

  // A refused save keeps what was picked.
  await dialog(page).getByLabel("Name").fill("");
  await dialog(page).getByRole("button", { name: "Add subject" }).click();
  await expect(dialog(page).getByText("Type a name.")).toBeVisible();
  expect(await values(page)).toEqual(picked);
  await dialog(page).getByLabel("Name").fill("Dragged");
  await dialog(page).getByRole("button", { name: "Add subject" }).click();
  await expect(heading(page, "Dragged")).toBeVisible();

  await page.reload();
  await choose(page, "Options for Dragged", "Edit subject");
  expect(await values(page)).toEqual(picked);
  await slider(page, "Hue").press("ArrowLeft");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  // Each opening starts fresh.
  await choose(page, "Options for Dragged", "Edit subject");
  expect(await values(page)).toEqual(picked);
  expect(await saved(userId)).toEqual([{ name: "Dragged", hue: picked[0], strength: picked[1] }]);
});

test("picks an icon by keyboard, and keeps it", async ({ page }) => {
  await signInAs(page, "iconic");
  await page.goto("/");
  await page.getByRole("button", { name: "New subject" }).click();
  const icons = dialog(page).getByRole("radiogroup", { name: "Icon" });
  await expect(icons.getByRole("radio", { name: "Book" })).toBeChecked();
  await dialog(page).getByLabel("Name").fill("Programming");
  await icons.getByRole("radio", { name: "Book" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(icons.getByRole("radio", { name: "Calculator" })).toBeChecked();
  await icons.getByTitle("Code").click();
  await dialog(page).getByRole("button", { name: "Add subject" }).click();
  await expect(heading(page, "Programming")).toBeVisible();
  await page.reload();
  await choose(page, "Options for Programming", "Edit subject");
  await expect(icons.getByRole("radio", { name: "Code" })).toBeChecked();
});

test("leaves the colour alone on a right click or a Control click", async ({ page }) => {
  await signInAs(page, "buttons");
  await page.goto("/");
  await page.getByRole("button", { name: "New subject" }).click();
  await settled(page);
  const box = (await pad(page).boundingBox())!;
  await page.mouse.click(box.x + 20, box.y + 20, { button: "right" });
  expect(await values(page)).toEqual([247, 50]);
  // A Mac opens the context menu for this one, which may swallow the release.
  await page.keyboard.down("Control");
  await page.mouse.click(box.x + 20, box.y + 20);
  await page.keyboard.up("Control");
  expect(await values(page)).toEqual([247, 50]);
});

test("picks a colour by keyboard", async ({ page }) => {
  const { userId } = await signInAs(page, "keys");
  await page.goto("/");
  await page.getByRole("button", { name: "New subject" }).press("Enter");
  await page.keyboard.type("Keyed");
  await page.keyboard.press("Tab");
  await expect(slider(page, "Hue")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  expect(await values(page)).toEqual([252, 55]);
  await page.keyboard.press("Tab");
  await expect(slider(page, "Strength")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  expect(await values(page)).toEqual([242, 40]);
  await page.keyboard.press("Enter");
  await expect(heading(page, "Keyed")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Options for Keyed" }).press("Enter");
  await expect(page.getByRole("menuitem", { name: "Edit subject" })).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await values(page)).toEqual([242, 40]);
  expect(await saved(userId)).toEqual([{ name: "Keyed", hue: 242, strength: 40 }]);
});

test.describe("by touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 520 } });

  test("drags on the pad without scrolling anything", async ({ page }) => {
    await signInAs(page, "touch");
    await page.goto("/");
    await page.getByRole("button", { name: "New subject" }).tap();
    await settled(page);
    await pad(page).evaluate((element) => element.scrollIntoView({ block: "center" }));
    const cdp = await page.context().newCDPSession(page);
    const scrolled = () => dialog(page).evaluate((element) => [element.scrollTop, window.scrollY]);
    const drag = async (x: number, from: number, to: number) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: from }] });
      for (let step = 1; step <= 10; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: from + ((to - from) * step) / 10 }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };

    const before = await scrolled();
    const box = (await pad(page).boundingBox())!;
    await drag(box.x + box.width / 2, box.y + box.height * 0.9, box.y + box.height * 0.1);
    const [hue, strength] = await values(page);
    expect(Math.abs(hue! - 180)).toBeLessThanOrEqual(2);
    expect(Math.abs(strength! - 90)).toBeLessThanOrEqual(2);
    expect(await scrolled()).toEqual(before);

    // A second finger is not the one dragging, though the browser captures it too.
    const held = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
    const other = (x: number) => ({ x: box.x + box.width * x, y: held.y, id: 2 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held] });
    const first = await values(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held, other(0.8)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [held, other(0.9)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(await values(page)).toEqual(first);

    // The same finger beside the pad does scroll, so the check above can fail.
    const title = (await dialog(page).getByText("Colour", { exact: true }).boundingBox())!;
    await drag(title.x + 10, title.y + 10, title.y - 150);
    await expect.poll(async () => (await scrolled())[0]).toBeGreaterThan(before[0]!);
  });
});
