import { expect, test, type Page } from "@playwright/test";
import { openPdf, reader, strip } from "./pdf";
import { sql } from "./queue";

const text = [
  ["Shortest job first", "The process with the shortest burst goes", "first, which gives the lowest average wait.", "Long jobs may never run: starvation."],
  ["Round robin", "Each process gets a time quantum in turn."],
];

/** Where some words are on the screen, by the page's own text. */
async function wordBox(page: Page, number: number, words: string) {
  await expect(page.locator(`[data-page="${number}"] .textLayer`)).toContainText(words);
  // Still moving, it would be somewhere else by the time the mouse gets there.
  await page.getByRole("region", { name: "PDF", exact: true }).evaluate((pane) => Promise.allSettled(pane.getAnimations({ subtree: true }).map((each) => each.finished)));
  return page.evaluate(
    ({ number, words }) => {
      const nodes = document.createTreeWalker(document.querySelector(`[data-page="${number}"] .textLayer`)!, NodeFilter.SHOW_TEXT);
      while (nodes.nextNode()) {
        const node = nodes.currentNode as Text;
        const at = node.data.indexOf(words);
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + words.length);
        const { x, y, width, height } = range.getBoundingClientRect();
        return { x, y, width, height };
      }
      throw new Error(`No ${words} on page ${number}`);
    },
    { number, words },
  );
}

async function selectFrom(page: Page, [fromPage, from]: [number, string], [toPage, to]: [number, string]) {
  const end = await wordBox(page, toPage, to);
  const start = await wordBox(page, fromPage, from);
  // Whole pixels, as a mouse sends. Between them, the browser may not start a selection.
  await page.mouse.move(Math.ceil(start.x), Math.round(start.y + start.height / 2));
  await page.mouse.down();
  await page.mouse.move(Math.floor(end.x + end.width), Math.round(end.y + end.height / 2), { steps: 6 });
  await page.mouse.up();
}
const select = (page: Page, from: string, to = from, number = 1) => selectFrom(page, [number, from], [number, to]);

const bar = (page: Page) => page.getByRole("group", { name: "Selected text" });
const list = (page: Page) => page.getByRole("list", { name: "Highlights" });
const term = (page: Page, name: string, number = 1) => list(page).getByRole("button", { name: `${name}, page ${number}`, exact: true });
const saved = async (userId: string) =>
  (await sql()`select term, meaning, color, page, jsonb_array_length(rects) as lines from notes where owner = ${userId} order by created_at`).map(
    (row) => `${row.term} | ${row.meaning} | ${row.color} | ${row.page} | ${row.lines}`,
  );

test("a colour highlights a word, and a phrase over two lines keeps its space", async ({ page }) => {
  const { userId } = await openPdf(page, "painter", text);
  await expect(page.getByText("Select text in the PDF to make your first note.")).toBeVisible();
  await select(page, "starvation");
  await bar(page).getByRole("button", { name: "Highlight pink" }).click();
  await expect(bar(page)).toBeHidden();
  await expect(term(page, "starvation")).toBeVisible();
  // The PDF keeps the focus, so the keys still work.
  await expect(reader(page)).toBeFocused();

  await select(page, "shortest burst", "first, which");
  await bar(page).getByRole("button", { name: "Highlight blue" }).click();
  await expect.poll(() => saved(userId)).toEqual(["starvation |  | pink | 1 | 1", "shortest burst goes first, which |  | blue | 1 | 2"]);
  // Down the page, not in the order they were made.
  await expect(list(page).getByRole("listitem").first()).toContainText("shortest burst goes first, which");

  await page.reload();
  await expect(page.locator("[data-highlight]")).toHaveCount(3);
  await select(page, "Long");
  await expect(bar(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toBeHidden();
  expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(true);
});

test("Explain saves in the last colour and goes to the meaning", async ({ page }) => {
  const { userId } = await openPdf(page, "explainer", text);
  await select(page, "average");
  await bar(page).getByRole("button", { name: "Highlight pink" }).click();
  await select(page, "burst");
  await bar(page).getByRole("button", { name: "Explain" }).click();
  await expect(page.getByLabel("Meaning of burst")).toBeFocused();
  await page.keyboard.type("One go on the CPU.");
  await expect.poll(() => saved(userId)).toEqual(["average |  | pink | 1 | 1", "burst | One go on the CPU. | pink | 1 | 1"]);
  await page.keyboard.press("Escape");
  await expect(reader(page)).toBeFocused();
});

test("a selection over two pages keeps the first page's part", async ({ page }) => {
  const { userId } = await openPdf(page, "twopages", text, { lastPage: 1 });
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Zoom out" }).click();
  await selectFrom(page, [1, "never run"], [2, "Each process"]);
  await bar(page).getByRole("button", { name: "Highlight yellow" }).click();
  await expect.poll(() => saved(userId)).toEqual(["never run: starvation. |  | yellow | 1 | 1"]);
});

test("zooming keeps a highlight on its words", async ({ page }) => {
  await openPdf(page, "zoomfit", text);
  await select(page, "starvation");
  await bar(page).getByRole("button", { name: "Highlight yellow" }).click();
  for (const zoom of ["Zoom in", "Zoom in", "Zoom out", "Zoom out", "Zoom out", "Zoom out"]) {
    await page.getByRole("button", { name: zoom }).click();
    await expect
      .poll(async () => {
        const word = await wordBox(page, 1, "starvation").catch(() => null);
        const mark = await page.locator("[data-highlight]").boundingBox();
        return word && mark ? Math.max(Math.abs(word.x - mark.x), Math.abs(word.y - mark.y), Math.abs(word.width - mark.width)) : 99;
      })
      .toBeLessThanOrEqual(2);
  }
});

test("a note can change colour and words, and a deleted one comes back", async ({ page }) => {
  const { userId } = await openPdf(page, "recolour", text);
  await select(page, "starvation");
  await bar(page).getByRole("button", { name: "Explain" }).click();
  await page.keyboard.type("Never getting a turn.");
  await page.getByRole("button", { name: "Make starvation blue" }).click();
  await page.getByRole("button", { name: "Edit starvation" }).click();
  await page.keyboard.type("Starving");
  await page.keyboard.press("Enter");
  const note = "Starving | Never getting a turn. | blue | 1 | 1";
  await expect.poll(() => saved(userId)).toEqual([note]);
  // Esc while editing leaves the words alone, and stays in the notes.
  await page.getByRole("button", { name: "Edit Starving" }).click();
  await page.keyboard.type("Nothing");
  await page.keyboard.press("Escape");
  await expect(term(page, "Starving")).toBeVisible();
  await expect(page.getByLabel("Meaning of Starving")).toBeFocused();

  await page.getByRole("button", { name: "Delete Starving" }).click();
  await expect(page.locator("[data-highlight]")).toHaveCount(0);
  await expect.poll(() => saved(userId)).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("[data-highlight]")).toHaveCount(1);
  await expect.poll(() => saved(userId)).toEqual([note]);
});

test("a highlight shows its note, and a note shows its highlight", async ({ page }) => {
  await openPdf(page, "picker", [...text, ...Array.from({ length: 10 }, () => ["Filler"]), ["Deadlines", "A deadline is a limit."]]);
  await strip(page).fill("13");
  await select(page, "deadline", "deadline", 13);
  await bar(page).getByRole("button", { name: "Highlight yellow" }).click();
  await strip(page).fill("1");
  await select(page, "starvation");
  await bar(page).getByRole("button", { name: "Highlight pink" }).click();
  const row = (name: string) => list(page).getByRole("listitem").filter({ hasText: name });
  await expect(row("starvation")).toHaveAttribute("data-shown", "true");

  await term(page, "deadline", 13).press("Enter");
  await expect(row("deadline")).toHaveAttribute("data-shown", "true");
  await expect(page.locator('[data-page="13"] [data-highlight]')).toBeInViewport();
  await expect(strip(page)).toHaveAttribute("aria-valuetext", "Page 13, not marked");

  await strip(page).fill("1");
  const box = await wordBox(page, 1, "starvation");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(row("starvation")).toHaveAttribute("data-shown", "true");
});

test("highlighting works on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { userId } = await openPdf(page, "phonemark", text);
  await select(page, "average wait");
  const box = (await bar(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(12);
  expect(box.x + box.width).toBeLessThanOrEqual(375 - 12);
  await bar(page).getByRole("button", { name: "Explain" }).click();
  await expect(page.getByLabel("Meaning of average wait")).toBeFocused();
  await page.keyboard.type("Mean time spent waiting.");
  await expect(page.getByRole("button", { name: "Delete average wait" })).toBeVisible();
  await expect.poll(() => saved(userId)).toEqual(["average wait | Mean time spent waiting. | yellow | 1 | 1"]);
  await term(page, "average wait").click();
  await expect(page.locator("[data-highlight]")).toBeInViewport();
  await expect(page.getByLabel("Meaning of average wait")).toBeHidden();
});

test("one word shows its dictionary meaning, which can be used and changed", async ({ page }) => {
  const { userId } = await openPdf(page, "looker", text);
  const asked: string[] = [];
  let answer = () => {};
  const ready = new Promise<void>((resolve) => (answer = resolve));
  const url = "https://en.wiktionary.org/wiki/starvation";
  await page.route("**/api/define", async (route) => {
    const { word } = route.request().postDataJSON();
    asked.push(word);
    await ready;
    await route.fulfill({ json: { word, meaning: "Being without food.", url } });
  });
  await select(page, "starvation");
  // Usable before the dictionary answers, and nothing moves when it does.
  const explain = bar(page).getByRole("button", { name: "Explain" });
  await expect(explain).toBeVisible();
  const before = await explain.boundingBox();
  answer();
  await expect(bar(page).getByText("Being without food.")).toBeVisible();
  expect(await explain.boundingBox()).toEqual(before);
  await expect(bar(page).getByRole("link", { name: "Wiktionary, CC BY-SA" })).toHaveAttribute("href", url);
  await bar(page).getByRole("button", { name: "Use this" }).click();
  const meaning = page.getByLabel("Meaning of starvation");
  await expect(meaning).toHaveValue("Being without food.");
  await meaning.fill("Never getting a turn.");
  await expect.poll(() => saved(userId)).toEqual(["starvation | Never getting a turn. | yellow | 1 | 1"]);

  // A phrase isn't looked up.
  await select(page, "average wait");
  await expect(explain).toBeVisible();
  expect(asked).toEqual(["starvation"]);
});

test("a word with no meaning to show leaves no trace of it", async ({ page }) => {
  await openPdf(page, "nolook", text);
  const answered = page.waitForResponse("**/api/define");
  await select(page, "starvation");
  await answered;
  await expect(bar(page).getByRole("button", { name: "Explain" })).toBeVisible();
  await expect(bar(page).getByRole("button", { name: "Use this" })).toHaveCount(0);
  await expect(bar(page).getByRole("link")).toHaveCount(0);
});
