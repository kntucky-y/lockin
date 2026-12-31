import { describe, expect, it } from "vitest";
import { cleanTerm, toPageRects, type Box } from "@/lib/anchor";

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height });
const page = box(100, 50, 600, 800);

describe("toPageRects", () => {
  it("gives page fractions that don't change with zoom", () => {
    const boxes = [box(160, 130, 90, 14), box(130, 150, 200, 14)];
    const zoom = (b: Box) => box(b.left * 2.5, b.top * 2.5, b.width * 2.5, b.height * 2.5);
    const rects = toPageRects(boxes, page);
    expect(rects[0]).toEqual({ x: 0.1, y: 0.1, w: 0.15, h: 0.0175 });
    expect(toPageRects(boxes.map(zoom), zoom(page))).toEqual(rects);
  });

  it("joins touching boxes on one line", () => {
    expect(toPageRects([box(160, 130, 60, 16), box(220, 132, 60, 16)], page)).toEqual([{ x: 0.1, y: 0.1, w: 0.2, h: 0.0225 }]);
  });

  it("joins a superscript to its line", () => {
    expect(toPageRects([box(160, 130, 60, 16), box(220, 126, 12, 10)], page)).toEqual([{ x: 0.1, y: 0.095, w: 0.12, h: 0.025 }]);
  });

  it("absorbs a box nested in another", () => {
    expect(toPageRects([box(160, 130, 60, 16), box(172, 134, 12, 8)], page)).toEqual([{ x: 0.1, y: 0.1, w: 0.1, h: 0.02 }]);
  });

  it("joins boxes bridged by a later one", () => {
    expect(toPageRects([box(160, 130, 60, 16), box(280, 130, 60, 16), box(220, 130, 60, 16)], page)).toHaveLength(1);
  });

  it("keeps two lines apart, and two columns", () => {
    expect(toPageRects([box(160, 130, 60, 16), box(160, 146, 60, 16)], page)).toHaveLength(2);
    expect(toPageRects([box(160, 130, 60, 16), box(400, 130, 60, 16)], page)).toHaveLength(2);
  });

  it("clips to the page and drops empty boxes", () => {
    expect(toPageRects([box(640, 130, 120, 16)], page)).toEqual([{ x: 0.9, y: 0.1, w: 0.1, h: 0.02 }]);
    expect(toPageRects([box(800, 130, 20, 16), box(160, 130, 0, 16)], page)).toEqual([]);
  });

  it("keeps at most 50 rects, from the top", () => {
    const lines = Array.from({ length: 60 }, (_, i) => box(160, 60 + i * 12, 60, 10));
    const rects = toPageRects(lines, page);
    expect(rects).toHaveLength(50);
    expect(rects[0]?.y).toBe(0.0125);
  });
});

describe("cleanTerm", () => {
  it("joins lines with one space", () => {
    expect(cleanTerm("end of\nthe line")).toBe("end of the line");
    expect(cleanTerm("end of \r\n\n the line")).toBe("end of the line");
  });

  it("mends a word split at a line end", () => {
    expect(cleanTerm("sched-\nuling")).toBe("scheduling");
    expect(cleanTerm("sched\u00AD\nuling")).toBe("scheduling");
    expect(cleanTerm("sched\u00ADuling")).toBe("scheduling");
  });

  it("keeps the hyphen when no lowercase letter follows", () => {
    expect(cleanTerm("Navier-\nStokes")).toBe("Navier-Stokes");
    expect(cleanTerm("one -\nTwo")).toBe("one - Two");
    expect(cleanTerm("5 -\nthe rest")).toBe("5 - the rest");
  });

  it("drops NULs, trims and cuts at 1000", () => {
    expect(cleanTerm("  a\u0000b  ")).toBe("ab");
    expect(cleanTerm("x".repeat(1200))).toHaveLength(1000);
    expect(cleanTerm(`${"x".repeat(999)}\u{1F600}`)).toBe("x".repeat(999));
  });
});
