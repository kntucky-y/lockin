import type { PageMark } from "@/lib/types";

export type Bar = { from: number; to: number; fill: number };

const GAP = 3;
const MIN_WIDTH = 6;

export function stripBars(pageCount: number, marks: PageMark[], width: number): Bar[] {
  const fit = Math.max(1, Math.floor((width + GAP) / (MIN_WIDTH + GAP)));
  const size = Math.ceil(pageCount / fit);
  const score = new Map(marks.map((mark) => [mark.page, mark.state === "got_it" ? 1 : 0.5]));
  return Array.from({ length: size && Math.ceil(pageCount / size) }, (_, i) => {
    const from = i * size + 1;
    const to = Math.min(from + size - 1, pageCount);
    let sum = 0;
    for (let page = from; page <= to; page++) sum += score.get(page) ?? 0;
    return { from, to, fill: sum / (to - from + 1) };
  });
}
