import { MAX_RECTS, MAX_TERM } from "@/lib/limits";
import type { Note, Rect } from "@/lib/types";

export type Box = { left: number; top: number; width: number; height: number };
export type Point = { x: number; y: number };
/** The least a box takes of its page, each way. */
export const MIN_BOX = 0.02;
const STEP = 0.01;

const round = (n: number) => Math.round(n * 1e5) / 1e5;
const between = (least: number, value: number, most: number) => round(Math.min(Math.max(value, least), most));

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

/** The part of the page between two corners, or nothing when it is small enough to be a slip. */
export function boxFrom(a: Point, b: Point, page: Box): Rect | null {
  const [left, right] = [a.x, b.x].map((x) => between(0, (x - page.left) / page.width, 1)).sort((a, b) => a - b) as [number, number];
  const [top, bottom] = [a.y, b.y].map((y) => between(0, (y - page.top) / page.height, 1)).sort((a, b) => a - b) as [number, number];
  const rect = { x: left, y: top, w: round(right - left), h: round(bottom - top) };
  return rect.w < MIN_BOX || rect.h < MIN_BOX ? null : rect;
}

const arrows: Record<string, [across: number, down: number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

/** Moves or resizes a box by one press of an arrow key. */
export function nudge(rect: Rect, key: string, resize: boolean): Rect {
  const { x, y, w, h } = rect;
  const [across, down] = arrows[key] ?? [0, 0];
  return resize
    ? { x, y, w: between(MIN_BOX, w + across, 1 - x), h: between(MIN_BOX, h + down, 1 - y) }
    : { x: between(0, x + across, 1 - w), y: between(0, y + down, 1 - h), w, h };
}

/** The smallest one there, so a highlight inside a box can still be picked. Of two as small, the one on top. */
export function hitAt(notes: Note[], x: number, y: number): Note | undefined {
  let hit: { note: Note; size: number } | undefined;
  for (const note of notes) {
    for (const rect of note.rects ?? []) {
      const size = rect.w * rect.h;
      if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h && size <= (hit?.size ?? Infinity)) hit = { note, size };
    }
  }
  return hit?.note;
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
