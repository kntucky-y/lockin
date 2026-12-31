import { describe, expect, it } from "vitest";
import { stripBars } from "@/lib/strip";

describe("stripBars", () => {
  it("gives one bar per page when they fit", () => {
    const bars = stripBars(24, [], 343);
    expect(bars).toHaveLength(24);
    expect(bars[23]).toEqual({ from: 24, to: 24, fill: 0 });
  });

  it("groups pages with no gap or overlap", () => {
    const bars = stripBars(300, [], 343);
    expect(bars).toHaveLength(38);
    expect(bars[0]?.from).toBe(1);
    expect(bars.at(-1)?.to).toBe(300);
    bars.slice(1).forEach((bar, i) => expect(bar.from).toBe((bars[i]?.to ?? 0) + 1));
  });

  it("starts grouping one page past what fits", () => {
    expect(stripBars(38, [], 343)).toHaveLength(38);
    expect(stripBars(39, [], 343)).toHaveLength(20);
  });

  it("averages the marks over a bar's pages", () => {
    // 9px holds one bar, 18px two.
    expect(stripBars(2, [{ page: 1, state: "got_it" }], 9)).toEqual([{ from: 1, to: 2, fill: 0.5 }]);
    expect(stripBars(1, [{ page: 1, state: "look_again" }], 9)[0]?.fill).toBe(0.5);
    expect(stripBars(3, [{ page: 3, state: "got_it" }], 18).map((b) => b.fill)).toEqual([0, 1]);
  });

  it("ignores a mark past the last page", () => {
    expect(stripBars(3, [{ page: 4, state: "got_it" }], 9)[0]?.fill).toBe(0);
  });

  it("handles no width and no pages", () => {
    expect(stripBars(10, [], 0)).toEqual([{ from: 1, to: 10, fill: 0 }]);
    expect(stripBars(0, [], 343)).toEqual([]);
  });
});
