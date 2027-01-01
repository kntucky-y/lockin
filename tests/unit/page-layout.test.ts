import { describe, expect, it } from "vitest";
import { ENDS, GAP, layoutPages, PAD, pageAt, pagesNear } from "@/lib/page-layout";

const letter = { width: 612, height: 792 };
const wide = { width: 1224, height: 792 };
const box = { width: 612 + 2 * PAD, height: 700 };

describe("layoutPages", () => {
  it("fits the widest page to the width, and zooms from there", () => {
    const fitted = layoutPages([letter, letter], box, 1);
    expect(fitted.scale).toBe(1);
    expect(fitted.pages.map((page) => page.top)).toEqual([PAD, PAD + 792 + ENDS + GAP]);
    expect(layoutPages([letter, wide], box, 1).pages.map((page) => page.width)).toEqual([306, 612]);
    expect(layoutPages([letter], box, 2).pages[0]).toMatchObject({ width: 1224, height: 1584 });
  });

  it("leaves room for the last page to reach the top", () => {
    const { height, pages } = layoutPages([letter, { width: 612, height: 100 }], box, 1);
    expect(height - box.height).toBe(pages[1]!.top - PAD);
  });
});

describe("where the reader is", () => {
  const layout = layoutPages(Array.from({ length: 300 }, () => letter), box, 1);
  const top = (page: number) => layout.pages[page - 1]!.top - PAD;

  it("counts a page once its top nears the top of the view", () => {
    expect(pageAt(layout, 0)).toBe(1);
    expect(pageAt(layout, top(7))).toBe(7);
    expect(pageAt(layout, top(7) - 90)).toBe(7);
    expect(pageAt(layout, top(7) - 300)).toBe(6);
    expect(pageAt(layout, layout.height - box.height)).toBe(300);
    // Safari scrolls past the top as it bounces.
    expect(pageAt(layout, -80)).toBe(1);
  });

  it("draws only what is within one screen", () => {
    expect(pagesNear(layout, 0, 700)).toEqual([1, 2]);
    expect(pagesNear(layout, top(150), 700)).toEqual([149, 151]);
    expect(pagesNear(layout, top(300), 700)).toEqual([299, 300]);
  });
});
