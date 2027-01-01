import { expect, it } from "vitest";
import { place } from "@/lib/tour-line";

const card = { width: 300, height: 160 };
const laptop = { width: 1280, height: 800 };
const phone = { width: 375, height: 700 };

it("hangs the card under the target, with one 45 degree bend down to it", () => {
  const { x, y, line, dot } = place({ x: 300, y: 200, width: 100, height: 40 }, card, laptop);
  // The ring stands 4 off the button, the line is 56 long and the bend takes its last 32.
  expect(line).toBe("M350 244V268L382 300");
  expect(dot).toEqual({ x: 382, y: 300 });
  expect([x, y]).toEqual([350, 300]);
});

it("turns towards the middle from the right edge", () => {
  const { x, line, dot } = place({ x: 1200, y: 20, width: 40, height: 40 }, card, laptop);
  expect(line).toBe("M1220 64V88L1188 120");
  expect(dot!.x).toBeGreaterThan(x);
  expect(dot!.x).toBeLessThan(x + card.width);
});

it("goes above when there is no room below", () => {
  const { y, line, dot } = place({ x: 300, y: 600, width: 100, height: 40 }, card, laptop);
  expect(y + card.height).toBe(540);
  expect(line).toBe("M350 596V572L382 540");
  expect(dot).toEqual({ x: 382, y: 540 });
});

it("goes beside a target as tall as the screen", () => {
  const right = place({ x: 0, y: 0, width: 300, height: 800 }, card, laptop);
  expect(right.x).toBe(360);
  expect(right.line).toBe("M304 400H328L360 432");
  const left = place({ x: 900, y: 0, width: 380, height: 800 }, card, laptop);
  expect(left.x + card.width).toBe(840);
  expect(left.line).toBe("M896 400H872L840 432");
});

it.each([laptop, phone])("keeps the whole card on the screen, and its dot on the card", (screen) => {
  for (let left = 0; left <= screen.width - 40; left += 20)
    for (let top = 0; top <= screen.height - 40; top += 20) {
      const { x, y, dot } = place({ x: left, y: top, width: 40, height: 40 }, card, screen);
      expect(x).toBeGreaterThanOrEqual(12);
      expect(y).toBeGreaterThanOrEqual(12);
      expect(x + card.width).toBeLessThanOrEqual(screen.width - 12);
      expect(y + card.height).toBeLessThanOrEqual(screen.height - 12);
      if (!dot) continue;
      expect(dot.x).toBeGreaterThanOrEqual(x);
      expect(dot.x).toBeLessThanOrEqual(x + card.width);
      expect(dot.y).toBeGreaterThanOrEqual(y);
      expect(dot.y).toBeLessThanOrEqual(y + card.height);
    }
});

it("draws no line without room or a target", () => {
  expect(place({ x: 0, y: 0, width: 375, height: 700 }, card, phone)).toEqual({ x: 37.5, y: 528, line: null, dot: null });
  expect(place(null, card, laptop)).toEqual({ x: 490, y: 320, line: null, dot: null });
});
