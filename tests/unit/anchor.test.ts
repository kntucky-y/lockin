import { describe, expect, it } from "vitest";
import { boxFrom, cleanTerm, hitAt, nudge, toPageRects, type Box } from "@/lib/anchor";
import type { Note, Rect } from "@/lib/types";

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height });
const page = box(100, 50, 600, 800);

describe("boxFrom", () => {
  const at = (x: number, y: number) => ({ x, y });
  const figure = { x: 0.1, y: 0.1, w: 0.5, h: 0.25 };

  it("is the same box whichever way it is drawn", () => {
    expect(boxFrom(at(160, 130), at(460, 330), page)).toEqual(figure);
    expect(boxFrom(at(460, 330), at(160, 130), page)).toEqual(figure);
    expect(boxFrom(at(160, 330), at(460, 130), page)).toEqual(figure);
  });

  it("stops at the edge of the page", () => {
    expect(boxFrom(at(400, 450), at(900, 2000), page)).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
    expect(boxFrom(at(400, 450), at(-20, 0), page)).toEqual({ x: 0, y: 0, w: 0.5, h: 0.5 });
  });

  it("takes a slip for no box at all", () => {
    expect(boxFrom(at(160, 130), at(166, 138), page)).toBeNull();
    expect(boxFrom(at(160, 130), at(460, 138), page)).toBeNull();
    expect(boxFrom(at(160, 130), at(172, 146), page)).toEqual({ x: 0.1, y: 0.1, w: 0.02, h: 0.02 });
  });
});

describe("nudge", () => {
  const press = (rect: Rect, key: string, resize = false, times = 1) => Array.from({ length: times }).reduce<Rect>((each) => nudge(each, key, resize), rect);

  it("moves and resizes by 1%", () => {
    const rect = { x: 0.3, y: 0.4, w: 0.4, h: 0.2 };
    expect(press(rect, "ArrowRight")).toEqual({ ...rect, x: 0.31 });
    expect(press(rect, "ArrowUp")).toEqual({ ...rect, y: 0.39 });
    expect(press(rect, "ArrowLeft", true)).toEqual({ ...rect, w: 0.39 });
    expect(press(rect, "ArrowDown", true)).toEqual({ ...rect, h: 0.21 });
    expect(press(rect, "a")).toEqual(rect);
  });

  it("never leaves the page, or gets too small", () => {
    const rect = { x: 0.3, y: 0.4, w: 0.4, h: 0.2 };
    expect(press(rect, "ArrowRight", false, 99)).toEqual({ ...rect, x: 0.6 });
    expect(press(rect, "ArrowUp", false, 99)).toEqual({ ...rect, y: 0 });
    expect(press(rect, "ArrowDown", true, 99)).toEqual({ ...rect, h: 0.6 });
    expect(press(rect, "ArrowLeft", true, 99)).toEqual({ ...rect, w: 0.02 });
  });
});

describe("hitAt", () => {
  const note = (id: string, ...rects: Rect[]) => ({ id, rects }) as Note;
  const figure = note("figure", { x: 0.1, y: 0.1, w: 0.5, h: 0.5 });
  const word = note("word", { x: 0.2, y: 0.2, w: 0.1, h: 0.02 }, { x: 0.2, y: 0.3, w: 0.1, h: 0.02 });

  it("picks a highlight inside a box, whichever came first", () => {
    for (const notes of [[figure, word], [word, figure]]) {
      expect(hitAt(notes, 0.25, 0.21)?.id).toBe("word");
      expect(hitAt(notes, 0.25, 0.31)?.id).toBe("word");
      expect(hitAt(notes, 0.5, 0.5)?.id).toBe("figure");
      expect(hitAt(notes, 0.9, 0.9)).toBeUndefined();
    }
  });

  it("picks the one on top of two as large", () => {
    expect(hitAt([word, note("newer", ...word.rects!)], 0.25, 0.21)?.id).toBe("newer");
  });
});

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
