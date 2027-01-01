import { cleanTerm, toPageRects, type Box } from "@/lib/anchor";
import { isLookupWord } from "@/lib/define";
import type { Rect } from "@/lib/types";

export type PageSelection = {
  page: number;
  term: string;
  rects: Rect[];
  /** Where it is on the screen. */
  anchor: Box;
  /** Set when it is one word a dictionary could know. */
  word: string | null;
};

/** What is selected on a PDF page. Over two pages, only the first one's part. */
export function readSelection(selection: Selection | null): PageSelection | null {
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const start = range.startContainer;
  const layer = (start instanceof Element ? start : start.parentElement)?.closest(".textLayer");
  const sheet = layer?.closest<HTMLElement>("[data-page]");
  if (!layer || !sheet) return null;

  // PDF.js ends each line with a <br>, which a range's own text leaves out.
  let text = "";
  const boxes: Box[] = [];
  const nodes = document.createTreeWalker(layer, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    if (!range.intersectsNode(node)) continue;
    if (node instanceof HTMLBRElement) text += "\n";
    if (!(node instanceof Text)) continue;
    const from = node === start ? range.startOffset : 0;
    const to = node === range.endContainer ? range.endOffset : node.length;
    if (from >= to) continue;
    text += node.data.slice(from, to);
    const part = document.createRange();
    part.setStart(node, from);
    part.setEnd(node, to);
    boxes.push(...part.getClientRects());
  }

  const term = cleanTerm(text);
  const rects = toPageRects(boxes, layer.getBoundingClientRect());
  if (!term || !rects.length) return null;
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return {
    page: Number(sheet.dataset.page),
    term,
    rects,
    anchor: {
      left,
      top,
      width: Math.max(...boxes.map((box) => box.left + box.width)) - left,
      height: Math.max(...boxes.map((box) => box.top + box.height)) - top,
    },
    word: isLookupWord(term) ? term : null,
  };
}
