import { MAX_RECTS, MAX_TERM } from "@/lib/limits";
import type { Rect } from "@/lib/types";

export type Box = { left: number; top: number; width: number; height: number };

const right = (b: Box) => b.left + b.width;
const bottom = (b: Box) => b.top + b.height;

function clip(b: Box, page: Box): Box {
  const left = Math.max(b.left, page.left);
  const top = Math.max(b.top, page.top);
  return { left, top, width: Math.min(right(b), right(page)) - left, height: Math.min(bottom(b), bottom(page)) - top };
}

function sameLine(a: Box, b: Box, maxGap: number): boolean {
  const overlap = Math.min(bottom(a), bottom(b)) - Math.max(a.top, b.top);
  const gap = Math.max(a.left, b.left) - Math.min(right(a), right(b));
  return overlap >= Math.min(a.height, b.height) / 2 && gap <= maxGap;
}

function union(a: Box, b: Box): Box {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  return { left, top, width: Math.max(right(a), right(b)) - left, height: Math.max(bottom(a), bottom(b)) - top };
}

export function toPageRects(boxes: Box[], page: Box): Rect[] {
  const lines: Box[] = [];
  for (let box of boxes.map((b) => clip(b, page))) {
    if (box.width <= 0 || box.height <= 0) continue;
    // Start over after each join: the grown box may now reach one checked earlier.
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || !sameLine(line, box, page.width / 100)) continue;
      box = union(line, box);
      lines.splice(i, 1);
      i = -1;
    }
    lines.push(box);
  }
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  return lines
    .sort((a, b) => a.top - b.top || a.left - b.left)
    .slice(0, MAX_RECTS)
    .map((b) => ({
      x: round((b.left - page.left) / page.width),
      y: round((b.top - page.top) / page.height),
      w: round(b.width / page.width),
      h: round(b.height / page.height),
    }));
}

export function cleanTerm(text: string): string {
  return (
    text
      .replaceAll("\u0000", "")
      // Before soft hyphens are dropped: one at a line end also marks a split word.
      .replace(/(?<=[\p{L}\p{M}])[-\u2010\u00AD][ \t]*[\r\n]\s*(?=\p{Ll})/gu, "")
      .replaceAll("\u00AD", "")
      // Any other hyphen on a letter belongs to the word, so only the line break goes.
      .replace(/(?<=[\p{L}\p{M}][-\u2010])[ \t]*[\r\n]\s*/gu, "")
      .replace(/\s*[\r\n]\s*/g, " ")
      .trim()
      .slice(0, MAX_TERM)
      // The cut must not leave half of a two-unit character.
      .replace(/[\uD800-\uDBFF]$/, "")
      .trimEnd()
  );
}
