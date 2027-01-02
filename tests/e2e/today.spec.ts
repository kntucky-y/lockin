import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers";
import { openPdf, picture, strip } from "./pdf";
import { sql } from "./queue";

const panel = (page: Page) => page.getByRole("region", { name: "Today" });
const shelf = (page: Page) => page.getByRole("navigation", { name: "Subjects" });
const rows = (page: Page) => page.getByRole("list", { name: "Documents" }).getByRole("listitem");
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const wire = (page: Page) => panel(page).locator("[data-wire]");

type Seed = { name: string; exam?: string; pages?: number | null; /** How many pages are Got it, and the day they were. */ got?: [count: number, on: string][] };

/** One subject for each, with one document, or none for `pages: undefined`. */
async function seed(userId: string, subjects: Seed[]) {
  const db = sql();
  const ids: string[] = [];
  for (const [index, { name, exam = null, pages, got = [] }] of subjects.entries()) {
    const [subject] = await db`insert into subjects (owner, name, hue, strength, exam_on, created_at) values (${userId}, ${name}, ${index * 31}, 40, ${exam}, now() - interval '1 hour' + ${index} * interval '1 second') returning id`;
    ids.push(String(subject!.id));
    if (pages === undefined) continue;
    const id = randomUUID();
    await db`insert into documents (id, owner, subject_id, title, file_path, page_count, file_size) values (${id}, ${userId}, ${subject!.id}, ${`${name} lecture`}, ${pages && `${userId}/${id}.pdf`}, ${pages}, ${pages && 1000})`;
    let page = 0;
    for (const [count, on] of got) {
      for (let n = 0; n < count; n++) await db`insert into page_marks (owner, document_id, page, state, marked_on) values (${userId}, ${id}, ${++page}, 'got_it', ${on})`;
    }
  }
  return ids;
}

test("says what is left before each exam", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 2, 9));
  const { userId } = await signInAs(page, "planner");
  const [now, before] = ["2027-01-02", "2027-01-01"];
  const cases: (Seed & { says: (string | RegExp)[]; boxes?: [all: number, done: number] })[] = [
    // 24 left and 1 done today, over 12 days.
    { name: "Ahead", exam: "2027-01-14", pages: 30, got: [[5, before], [1, now]], says: ["12 days", "until the exam", "1 of 3 pages today"], boxes: [3, 1] },
    { name: "Met", exam: "2027-01-14", pages: 36, got: [[3, now]], says: ["3 of 3 pages today. Done for today."], boxes: [3, 3] },
    { name: "Many", exam: "2027-01-03", pages: 20, says: ["1 day", "0 of 20 pages today"] },
    { name: "Finished", exam: "2027-01-14", pages: 2, got: [[2, before]], says: ["12 days", "Every page is Got it."] },
    { name: "Sitting", exam: now, pages: 5, says: ["Exam today", "5 pages left"] },
    { name: "Past", exam: "2026-12-14", pages: 6, got: [[1, before]], says: ["Exam was 14 December", "5 pages left"] },
    { name: "Undated", pages: 5, says: ["No exam date yet", "5 pages left"] },
    { name: "Notes only", exam: "2027-01-14", pages: null, says: ["12 days", "until the exam"] },
  ];
  const ids = await seed(userId, cases);
  for (const [index, { name, says, boxes = [0, 0] }] of cases.entries()) {
    await page.goto(`/?s=${ids[index]}`);
    await expect(title(page), name).toHaveText(name);
    for (const words of says) await expect(panel(page).getByText(words, { exact: true }), name).toBeVisible();
    await expect(panel(page).locator("[data-goal]"), name).toHaveCount(boxes[0] ?? 0);
    await expect(panel(page).locator('[data-goal="done"]'), name).toHaveCount(boxes[1] ?? 0);
    if (name === "Notes only") await expect(panel(page).getByText(/pages? (left|today)/)).toHaveCount(0);
    await expect(panel(page).getByRole("button", { name: "Add a date" }), name).toHaveCount(name === "Undated" ? 1 : 0);
  }

  await page.goto(`/?s=${ids[6]}`);
  await panel(page).getByRole("button", { name: "Add a date" }).click();
  await page.locator("dialog[open]").getByLabel("Exam date").fill("2027-01-04");
  await page.locator("dialog[open]").getByRole("button", { name: "Save" }).click();
  await expect(panel(page).getByText("0 of 3 pages today")).toBeVisible();
  await expect(page.getByText("1 PDF. Exam on Monday 4 January.")).toBeVisible();
  // The button is gone, so focus goes to the one that opens the same form.
  await expect(page.getByRole("button", { name: "Options for Undated", exact: true })).toBeFocused();

  // Another notebook changes the panel, and the keyboard stays on the shelf.
  await shelf(page).getByRole("link", { name: "Undated" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(panel(page).getByText("Exam was 14 December")).toBeVisible();
  await expect(shelf(page).getByRole("link", { name: "Past" })).toBeFocused();
});

test("adding a date keeps the keyboard's place when the form closes before the new date arrives", async ({ page }) => {
  const { userId } = await signInAs(page, "datekeys");
  const ids = await seed(userId, ["One", "Two", "Three", "Four"].map((name) => ({ name, pages: 5 })));
  // The form closes at once.
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const id of ids) {
    await page.goto(`/?s=${id}`);
    await panel(page).getByRole("button", { name: "Add a date" }).press("Enter");
    await page.locator("dialog[open]").getByLabel("Exam date").fill("2099-01-04");
    await page.keyboard.press("Enter");
    await expect(panel(page).getByRole("button", { name: "Add a date" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Options for (One|Two|Three|Four)$/ })).toBeFocused();
  }
});

test("goes on from the page where reading stopped, with a picture of it", async ({ page, browser }) => {
  const { userId, documentId } = await openPdf(page, "pickup", 24, { lastPage: 14 });
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 14, not marked");
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.getByRole("link", { name: "Library" }).click();
  await expect(panel(page)).toContainText("Pick up where you stopped");
  await expect(panel(page).getByRole("heading", { name: "CPU scheduling" })).toBeVisible();
  await expect(panel(page)).toContainText("Page 14 of 24");
  await expect.poll(() => picture(page, documentId)).toMatchObject({ page: 14 });
  await expect(panel(page).locator("img")).toHaveJSProperty("complete", true);
  await expect(rows(page).locator("img")).toHaveCount(1);
  await panel(page).getByRole("link", { name: "Keep reading" }).click();
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 14, not marked");

  // Another browser has no pictures, and shows a plain page instead.
  const other = await browser.newContext({ storageState: await page.context().storageState() });
  const elsewhere = await other.newPage();
  elsewhere.on("pageerror", (error) => problems.push(error.message));
  await elsewhere.goto("/");
  await expect(panel(elsewhere)).toContainText("Page 14 of 24");
  await expect(panel(elsewhere).locator("[data-plain]")).not.toHaveCount(0);
  await expect(elsewhere.locator("main img")).toHaveCount(0);
  await other.close();
  expect(problems).toEqual([]);

  const db = sql();
  await db`update documents set read_at = null, last_page = 1 where owner = ${userId}`;
  await page.goto("/");
  await expect(panel(page)).toContainText("Ready to read");
  await expect(panel(page).getByRole("link", { name: "Start reading" })).toHaveAttribute("href", `/d/${documentId}`);
  const [note] = await db`insert into documents (owner, subject_id, title, read_at) select ${userId}, subject_id, 'Friday', now() from documents where id = ${documentId} returning id`;
  await db`insert into notes (id, owner, document_id, term, meaning, color) values (gen_random_uuid(), ${userId}, ${note!.id}, 'Quantum', '', 'blue'), (gen_random_uuid(), ${userId}, ${note!.id}, 'Aging', '', 'blue')`;
  await page.reload();
  await expect(panel(page)).toContainText("Pick up where you stopped");
  await expect(panel(page).getByText("2 to explain")).toBeVisible();
  await panel(page).getByRole("link", { name: "Open notes" }).click();
  await expect(page).toHaveURL(`/d/${note!.id}`);
});

test("joins the last note to its page only when that is the page shown", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { userId, documentId } = await openPdf(page, "joiner", 9, { lastPage: 3 });
  const rects = JSON.stringify([{ x: 0.12, y: 0.5, w: 0.3, h: 0.02 }]);
  const db = sql();
  await db`insert into notes (id, owner, document_id, term, meaning, color, page, rects) values (gen_random_uuid(), ${userId}, ${documentId}, 'Starvation', 'Never getting a turn.', 'pink', 3, ${rects}::jsonb)`;
  await page.goto("/");
  await expect(panel(page).getByText("Starvation")).toBeVisible();
  await expect(panel(page).getByText("Your last note", { exact: true })).toBeVisible();
  await expect(wire(page)).toBeVisible();
  // It starts at the end of the highlight and ends at the note.
  const gap = await panel(page).evaluate((element) => {
    const box = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
    const [line, mark, note] = [box("[data-wire]"), box("[data-highlight]"), box("[data-note]")];
    return [Math.abs(line.left - mark.right), note.left - line.right];
  });
  expect(gap[0]).toBeLessThan(4);
  expect(gap[1]).toBeGreaterThanOrEqual(0);
  expect(gap[1]).toBeLessThan(24);

  await page.setViewportSize({ width: 1040, height: 800 });
  await expect(wire(page)).toBeHidden();
  await expect(panel(page).getByText("Starvation")).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });

  await db`update notes set page = 5 where owner = ${userId}`;
  await page.reload();
  await expect(panel(page).getByText("Your last note, page 5")).toBeVisible();
  await expect(wire(page)).toHaveCount(0);
  await expect(panel(page).locator("[data-highlight]")).toHaveCount(0);
});

test("has no panel for a subject with no documents, and the shelf stays where it was", async ({ page }) => {
  const { userId } = await signInAs(page, "nodocs");
  const ids = await seed(userId, [{ name: "Full", pages: 4 }, { name: "Empty" }]);
  await page.goto(`/?s=${ids[0]}`);
  await expect(panel(page)).toBeVisible();
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await shelf(page).getByRole("link", { name: "Full" }).focus();
    await page.keyboard.press("Home");
    await expect(title(page)).toHaveText("Full");
    const before = (await shelf(page).boundingBox())!.y;
    await page.keyboard.press("End");
    await expect(title(page)).toHaveText("Empty");
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByText("Nothing here yet.")).toBeVisible();
    await expect(page.locator("main section").getByText("Drop a PDF here, or choose one").first()).toBeVisible();
    expect(Math.abs((await shelf(page).boundingBox())!.y - before)).toBeLessThan(1);
  }
});

test("keeps its parts clear of each other on a phone, whatever they say", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 2, 9));
  const { userId } = await signInAs(page, "crowded");
  const names = ["Few", "Many", "Finished", "Sitting", "Past", "Undated"];
  const ids = await seed(userId, [
    { name: "Few", exam: "2027-01-14", pages: 24 },
    { name: "Many", exam: "2027-01-03", pages: 200 },
    { name: "Finished", exam: "2027-01-14", pages: 1, got: [[1, "2027-01-01"]] },
    { name: "Sitting", exam: "2027-01-02", pages: 200 },
    { name: "Past", exam: "2026-12-14", pages: 200 },
    { name: "Undated", pages: 200 },
  ]);
  await sql()`update documents set title = 'Introduction to process scheduling and deadlocks', read_at = now() where owner = ${userId}`;
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [index, id] of ids.entries()) {
      await page.goto(`/?s=${id}`);
      await expect(panel(page).getByText(/exam/i).first()).toBeVisible();
      const gaps = await panel(page).evaluate((section) => {
        const box = (element: Element) => element.getBoundingClientRect();
        const [button, pile, exam, around] = [box(section.querySelector("a")!), box(section.querySelector('[aria-hidden="true"]')!), section.lastElementChild!, box(section)];
        const parts = [...exam.querySelectorAll("*")].map(box).filter((each) => each.width > 1);
        const top = Math.min(...parts.map((each) => each.top));
        return {
          aboveExam: top - button.bottom,
          belowExam: around.bottom - Math.max(...parts.map((each) => each.bottom)),
          besideExam: around.right - Math.max(...parts.map((each) => each.right)),
          // Nothing, where the pages have no room and aren't drawn.
          besideButton: pile.width ? pile.left - button.right : around.right - button.right,
        };
      });
      for (const [where, gap] of Object.entries(gaps)) expect.soft(gap, `${names[index]} at ${width}, ${where}`).toBeGreaterThanOrEqual(8);
    }
  }
});

test("shows the four latest documents, and then all of them", async ({ page }) => {
  const { userId } = await signInAs(page, "manydocs");
  const [id] = await seed(userId, [{ name: "Busy" }]);
  await sql()`insert into documents (owner, subject_id, title, created_at) select ${userId}, ${id}, 'Note ' || n, now() - n * interval '1 day' from generate_series(1, 9) n`;
  await page.goto("/");
  await expect(rows(page).getByRole("link")).toContainText(["Note 1", "Note 2", "Note 3", "Note 4"]);
  await expect(rows(page)).toHaveCount(4);
  await page.getByRole("button", { name: "Show all 9" }).click();
  await expect(rows(page)).toHaveCount(9);
  await expect(rows(page).nth(4).getByRole("link")).toBeFocused();
  await expect(page.getByRole("button", { name: /^Show all/ })).toHaveCount(0);
});
