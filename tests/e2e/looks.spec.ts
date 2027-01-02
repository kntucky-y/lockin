import { expect, test, type Page } from "@playwright/test";
import { openPdf } from "./pdf";
import { sql } from "./queue";

const lines = ["Shortest job first", ...Array.from({ length: 18 }, () => "The process with the shortest burst goes first, which helps.")];

/** Words whose colour is too close to what is behind them, as it is drawn. */
const faint = (page: Page) =>
  page.evaluate(() => {
    const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
    const read = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return { rgb: [r!, g!, b!], alpha: a! / 255 };
    };
    const over = (top: ReturnType<typeof read>, under: number[]) => under.map((value, index) => top.rgb[index]! * top.alpha + value * (1 - top.alpha));
    const light = (rgb: number[]) => {
      const [r, g, b] = rgb.map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const behind = (element: Element): number[] => {
      const layers = [];
      for (let each: Element | null = element; each; each = each.parentElement) layers.push(read(getComputedStyle(each).backgroundColor));
      return layers.reduceRight((under, layer) => over(layer, under), [255, 255, 255]);
    };
    const found: string[] = [];
    for (const element of document.querySelectorAll("body *")) {
      const words = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent!.trim()).join(" ").trim();
      // The PDF's own text lies unseen over its picture, and a disabled button needs no contrast.
      if (!words || !element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || element.closest(".textLayer, :disabled, .sr-only")) continue;
      const under = behind(element);
      const [high, low] = [light(over(read(getComputedStyle(element).color), under)), light(under)].sort((a, b) => b - a);
      const ratio = (high! + 0.05) / (low! + 0.05);
      if (ratio < 4.5) found.push(`${words.slice(0, 40)}: ${ratio.toFixed(2)}`);
    }
    return found;
  });

/** How far apart two of the theme's colours are. */
const apart = (page: Page, pairs: [string, string][]) =>
  page.evaluate((pairs) => {
    const style = getComputedStyle(document.documentElement);
    const light = (name: string) => {
      const hex = style.getPropertyValue(name).trim();
      const full = hex.length === 4 ? [...hex.slice(1)].map((each) => each + each).join("") : hex.slice(1);
      const [r, g, b] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    return pairs.flatMap(([one, two]) => {
      const [high, low] = [light(one), light(two)].sort((a, b) => b - a);
      const ratio = (high! + 0.05) / (low! + 0.05);
      return ratio < 3 ? [`${one} on ${two}: ${ratio.toFixed(2)}`] : [];
    });
  }, pairs);

const sizes = { wide: { width: 1440, height: 900 }, phone: { width: 375, height: 812 } };

for (const [name, theme, size] of [
  ["lightwide", "light", "wide"],
  ["lightphone", "light", "phone"],
  ["darkwide", "dark", "wide"],
  ["darkphone", "dark", "phone"],
] as const) {
  test(`every screen fits and reads well, ${theme} and ${size}`, async ({ page }, info) => {
    await page.setViewportSize(sizes[size]);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    const problems: string[] = [];
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    page.on("pageerror", (error) => problems.push(error.message));

    async function look(screen: string) {
      await page.waitForTimeout(100);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect.soft(wide, `${screen} scrolls sideways`).toBeLessThanOrEqual(0);
      expect.soft(await faint(page), `${screen} has faint words`).toEqual([]);
      await page.screenshot({ path: info.outputPath(`${screen}.png`) });
    }

    await page.goto("/sign-in");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await look("sign-in");

    const { userId, documentId } = await openPdf(page, name, Array.from({ length: 24 }, () => lines));
    const db = sql();
    const [first] = await db`select id from subjects where owner = ${userId}`;
    const [empty] = await db`insert into subjects (owner, name, hue, strength, created_at) values (${userId}, 'Operating systems and networks', 12, 100, now() + interval '1 second') returning id`;
    const [classNote] = await db`insert into documents (owner, subject_id, title) values (${userId}, ${first!.id}, 'Friday''s class') returning id`;
    await db`insert into page_marks (owner, document_id, page, state) select ${userId}, ${documentId}, page, case when page % 4 = 0 then 'look_again' else 'got_it' end from generate_series(1, 13) page`;
    const rects = (y: number) => JSON.stringify([{ x: 0.12, y, w: 0.3, h: 0.022 }]);
    await db`
      insert into notes (id, owner, document_id, term, meaning, color, page, rects) values
        (gen_random_uuid(), ${userId}, ${documentId}, 'Shortest job first', 'Runs the process that needs the least time.', 'yellow', 1, ${rects(0.075)}),
        (gen_random_uuid(), ${userId}, ${documentId}, 'burst', '', 'blue', 1, ${rects(0.135)}),
        (gen_random_uuid(), ${userId}, ${documentId}, 'helps', 'Lower average wait.', 'pink', 1, ${rects(0.195)}),
        (gen_random_uuid(), ${userId}, ${classNote!.id}, 'Dispatcher', 'Hands the CPU to the process that was chosen.', 'yellow', null, null),
        (gen_random_uuid(), ${userId}, ${classNote!.id}, 'Context switch', '', 'yellow', null, null)`;
    await db`insert into study_days (owner, day) select ${userId}, current_date - n from generate_series(0, 20) n where n % 6 <> 5`;

    await page.reload();
    await expect(page.locator("canvas").first()).toBeVisible();
    await look("pdf");
    if (size === "phone") {
      await page.getByRole("button", { name: "Notes", exact: true }).click();
      await look("pdf-notes");
    }
    await page.getByRole("button", { name: "Hide meanings" }).click();
    await look("pdf-hidden");
    await page.goto(page.url().replace(/#.*/, "") + "/sheet");
    await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeEnabled();
    await look("sheet");
    await page.goto(`/d/${classNote!.id}`);
    await expect(page.getByLabel("New keyword")).toBeVisible();
    await look("class-note");
    await page.getByRole("button", { name: "Hide meanings" }).click();
    await look("class-note-hidden");
    await page.getByRole("button", { name: "Lock in" }).click();
    await look("lock-in");
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.waitForTimeout(300);
    await look("locked-in");
    await page.getByRole("button", { name: "Stop" }).click();
    await look("lock-in-result");
    await page.goto("/");
    await expect(page.getByRole("link", { name: /^CPU scheduling/ })).toBeVisible();
    await look("library");
    await page.getByRole("button", { name: "Import PDF" }).click();
    await look("import");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.getByRole("searchbox").fill("process");
    await expect(page.getByText("2 notes found")).toBeVisible();
    await look("search");
    await page.goto(`/?s=${empty!.id}`);
    await expect(page.getByText("Nothing here yet.")).toBeVisible();
    await look("empty-subject");
    await page.goto("/profile");
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await look("profile");
    await page.goto("/private");
    await look("private");

    // The strip, the outlines of fields and the rings around what has focus.
    expect(
      await apart(page, [["--fill", "--sunk"], ["--fill", "--surface"], ["--fill", "--bg"], ["--muted", "--surface"], ["--muted", "--bg"], ["--muted", "--sunk"], ["--text", "--surface"], ["--text", "--bg"], ["--text", "--accent"]]),
    ).toEqual([]);
    expect(problems).toEqual([]);
    // The browser reports a page that isn't there as an error of its own.
    await page.goto("/nowhere");
    await look("not-found");
  });
}
