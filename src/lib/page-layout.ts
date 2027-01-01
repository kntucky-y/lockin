// Where each PDF page goes. Worked out instead of measured, so an undrawn page already has its real place.
export type Size = { width: number; height: number };
export type PageBox = Size & { top: number };
export type PageLayout = { scale: number; /** The width a page fits at 100%. */ fit: number; pages: PageBox[]; height: number };

export const PAD = 16;
/** The row with Look again and Got it, under each page. */
export const ENDS = 60;
export const GAP = 20;
// How far down the view a page's top may be and still be the one being read.
const READING = 120;

export function layoutPages(sizes: Size[], box: Size, zoom: number): PageLayout {
  const fit = Math.max(1, box.width - 2 * PAD);
  const widest = sizes.reduce((most, { width }) => Math.max(most, width), 1);
  const scale = (fit / widest) * zoom;
  let top = PAD;
  const pages = sizes.map(({ width, height }) => {
    const page = { top, width: width * scale, height: height * scale };
    top += page.height + ENDS + GAP;
    return page;
  });
  return { scale, fit, pages, height: Math.max(top, (pages.at(-1)?.top ?? 0) - PAD + box.height) };
}

/** The page being read, from 1. */
export function pageAt({ pages }: PageLayout, scrollTop: number): number {
  return Math.max(1, pages.findLastIndex((page) => page.top <= scrollTop + READING) + 1);
}

/** The first and last page within one screen of the view. */
export function pagesNear({ pages }: PageLayout, scrollTop: number, screen: number): [number, number] {
  const first = pages.findIndex((page) => page.top + page.height > scrollTop - screen);
  const last = pages.findLastIndex((page) => page.top < scrollTop + 2 * screen);
  return [Math.max(first, 0) + 1, last + 1];
}
