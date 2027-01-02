"use client";

import "react-pdf/dist/Page/TextLayer.css";
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type Ref } from "react";
import { BoxLayer } from "@/components/study/box-layer";
import { Dots } from "@/components/study/dots";
import { HighlightLayer, type Shown } from "@/components/study/highlight-layer";
import { PageEnds } from "@/components/study/page-ends";
import { hitAt } from "@/lib/anchor";
import { cn } from "@/lib/cn";
import { ENDS, layoutPages, PAD, pageAt, pagesNear, type Size } from "@/lib/page-layout";
import { Document, Page, pdfOptions, type pdfjs } from "@/lib/pdfjs";
import { readSelection, type PageSelection } from "@/lib/selection";
import type { MarkState, Note, PageMark, Rect } from "@/lib/types";

type Pdf = Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;

export type PaneHandle = {
  goTo: (page: number, options?: { jump?: boolean; /** What to bring into view, instead of the top of the page. */ at?: Rect }) => void;
  focus: () => void;
};

type PdfPaneProps = {
  handle: Ref<PaneHandle>;
  file: Blob;
  marks: PageMark[];
  /** The notes with a highlight. */
  highlights: Note[];
  shown: Shown;
  /** The page being read. */
  page: number;
  /** 1 fits the width. */
  zoom: number;
  onPage: (page: number) => void;
  onMark: (page: number, state: MarkState | null) => void;
  /** Nothing, once the text isn't selected or is out of view. */
  onSelect: (selection: PageSelection | null) => void;
  /** Every page takes a drag, or the one with this number has a box to place from the keyboard. */
  boxing: "any" | number | null;
  onBox: (page: number, rect: Rect) => void;
  /** A click on a highlight. */
  onPick: (id: string) => void;
  onReady: () => void;
  /** The first page is there to read. */
  onDrawn: () => void;
  onFail: () => void;
  /** No page has text that can be selected. */
  onScan: () => void;
};

// Some browsers draw nothing at all past this many dots.
const MAX_DOTS = 16_000_000;
const GLIDE_MS = 700;
// Long enough that a selection still being made doesn't count.
const SELECT_MS = 200;
const none: Note[] = [];

async function readSizes(pdf: Pdf): Promise<Size[]> {
  const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, index) => pdf.getPage(index + 1)));
  return pages.map((page) => {
    const { width, height } = page.getViewport({ scale: 1 });
    return { width, height };
  });
}

async function isScan(pdf: Pdf, stopped: () => boolean): Promise<boolean> {
  for (let number = 1; number <= pdf.numPages && !stopped(); number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    if (items.some((item) => "str" in item && item.str.trim())) return false;
  }
  return !stopped();
}

type DrawingProps = Size & { number: number; scale: number; onDrawn: () => void; children: ReactNode };

/** One page, under dots until it is drawn at this size. */
function Drawing({ number, scale, width, height, onDrawn, children }: DrawingProps) {
  const [drawnAt, setDrawnAt] = useState(0);
  // A page that can't be drawn is left white, not waiting for ever.
  function settle() {
    setDrawnAt(scale);
    onDrawn();
  }
  return (
    <>
      <Page
        pageNumber={number}
        scale={scale}
        devicePixelRatio={Math.min(window.devicePixelRatio, Math.sqrt(MAX_DOTS / (width * height)))}
        renderAnnotationLayer={false}
        suspense={false}
        loading={null}
        error={null}
        onRenderSuccess={settle}
        onRenderError={settle}
        onLoadError={settle}
      >
        {children}
      </Page>
      <Dots waiting={drawnAt !== scale} />
    </>
  );
}

type SheetProps = Size & { number: number; top: number; left: number; fit: number; scale: number; drawn: boolean; current: boolean; state: MarkState | undefined; highlights: Note[]; shown: Shown; boxing: "drag" | "keys" | null } & Pick<PdfPaneProps, "onMark" | "onPick" | "onBox" | "onDrawn">;

const Sheet = memo(function Sheet({ number, top, left, width, height, fit, scale, drawn, current, state, highlights, shown, boxing, onMark, onPick, onBox, onDrawn }: SheetProps) {
  function onClick(event: MouseEvent<HTMLElement>) {
    if (getSelection()?.isCollapsed === false) return;
    const page = event.currentTarget.querySelector(".textLayer")?.getBoundingClientRect();
    if (!page) return;
    const hit = hitAt(highlights, (event.clientX - page.left) / page.width, (event.clientY - page.top) / page.height);
    if (hit) onPick(hit.id);
  }

  return (
    <div className="absolute" style={{ top, left, width }}>
      {/* White in both themes, so figures keep their colours. */}
      {/* A mouse can click a highlight. The keyboard has its note, which leads here. */}
      <div data-page={number} data-current={current || undefined} onClick={onClick} className="relative isolate overflow-hidden rounded-[4px] border border-border bg-white" style={{ width, height }}>
        {drawn && (
          <Drawing number={number} scale={scale} width={width} height={height} onDrawn={onDrawn}>
            <HighlightLayer notes={highlights} shown={shown} />
            {boxing && <BoxLayer key={boxing} page={number} keys={boxing === "keys"} onBox={onBox} />}
          </Drawing>
        )}
      </div>
      {/* Stays in view beside a page zoomed past the edge. */}
      <div className="sticky left-4" style={{ width: Math.min(fit, Math.max(width, 300)), height: ENDS }}>
        <PageEnds page={number} state={state} current={current} onMark={onMark} />
      </div>
    </div>
  );
});

export function PdfPane({ handle, file, marks, highlights, shown, page, zoom, boxing, onPage, onMark, onSelect, onPick, onBox, onReady, onDrawn, onFail, onScan }: PdfPaneProps): ReactNode {
  const scroller = useRef<HTMLDivElement>(null);
  const [sizes, setSizes] = useState<Size[] | null>(null);
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const [near, setNear] = useState<[number, number]>([page, page]);
  const layout = useMemo(() => (sizes && box.width ? layoutPages(sizes, box, zoom) : null), [sizes, box, zoom]);
  // Where the reader is, as a page and how far down and across it, so a new size keeps the same words in view.
  const place = useRef({ page, down: 0, across: 0.5 });
  const gliding = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setBox({ width, height });
    });
    observer.observe(scroller.current!);
    return () => observer.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const element = scroller.current;
    if (!element || !layout) return;
    const { scrollTop, scrollLeft, clientWidth, clientHeight, scrollWidth } = element;
    const [first, last] = pagesNear(layout, scrollTop, clientHeight);
    setNear((near) => (near[0] === first && near[1] === last ? near : [first, last]));
    const reading = pageAt(layout, scrollTop);
    const { top, height } = layout.pages[reading - 1]!;
    place.current = { page: reading, down: (scrollTop + PAD - top) / height, across: (scrollLeft + clientWidth / 2) / scrollWidth };
    // A glide passes other pages on its way, and none of them is being read.
    if (!gliding.current) onPage(reading);
  }, [layout, onPage]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || !layout) return;
    const { page, down, across } = place.current;
    const { top, height } = layout.pages[Math.min(page, layout.pages.length) - 1]!;
    element.scrollTo({ top: top - PAD + down * height, left: across * element.scrollWidth - element.clientWidth / 2, behavior: "instant" });
    // Nothing may have moved, as at the top of the first page, but a smaller size still brings more pages near.
    element.dispatchEvent(new Event("scroll"));
  }, [layout]);

  useEffect(() => () => clearTimeout(gliding.current), []);

  useImperativeHandle(
    handle,
    () => ({
      focus: () => scroller.current?.focus({ preventScroll: true }),
      goTo(page, { jump = false, at } = {}) {
        const element = scroller.current;
        const target = layout?.pages[page - 1];
        if (!element || !target) {
          // Not laid out yet, so it opens there instead.
          place.current = { page, down: 0, across: 0.5 };
          return;
        }
        // A highlight goes a quarter of the way down, but never above its own page, which would then not be the one being read.
        const top = target.top - PAD + Math.max(0, (at?.y ?? 0) * target.height + PAD - element.clientHeight / 4);
        // Near pages glide. Far ones jump, so nobody watches twenty pages fly past.
        const smooth = !jump && Math.abs(top - element.scrollTop) < element.clientHeight * 1.5 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
        clearTimeout(gliding.current);
        gliding.current = setTimeout(() => (gliding.current = undefined), smooth ? GLIDE_MS : 60);
        const left = at && Math.max(0, (element.scrollWidth - target.width) / 2) + at.x * target.width - element.clientWidth / 4;
        element.scrollTo({ top, left, behavior: smooth ? "smooth" : "instant" });
      },
    }),
    [layout],
  );

  useEffect(() => {
    const element = scroller.current!;
    let pressed = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (pressed) return;
        const found = readSelection(getSelection());
        const view = element.getBoundingClientRect();
        const inView = found && found.anchor.top < view.bottom && found.anchor.top + found.anchor.height > view.top;
        onSelect(inView ? found : null);
      }, SELECT_MS);
    };
    const hide = () => {
      onSelect(null);
      read();
    };
    const press = () => {
      pressed = true;
    };
    const release = () => {
      pressed = false;
      read();
    };
    document.addEventListener("selectionchange", hide);
    element.addEventListener("scroll", hide);
    element.addEventListener("pointerdown", press);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", hide);
      element.removeEventListener("scroll", hide);
      element.removeEventListener("pointerdown", press);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [onSelect]);

  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);
  async function onLoad(pdf: Pdf) {
    try {
      const sizes = await readSizes(pdf);
      if (!live.current) return;
      setSizes(sizes);
      if (await isScan(pdf, () => !live.current)) onScan();
    } catch {
      if (live.current) onFail();
    }
  }

  const ready = layout !== null;
  useEffect(() => {
    if (ready) onReady();
  }, [ready, onReady]);
  useEffect(() => {
    // Arrows, Space and Page Down scroll at once, unless someone is already busy elsewhere.
    if (ready && document.activeElement === document.body) scroller.current?.focus({ preventScroll: true });
  }, [ready]);

  const states = useMemo(() => new Map(marks.map((mark) => [mark.page, mark.state])), [marks]);
  const byPage = useMemo(() => Map.groupBy(highlights, (note) => note.page), [highlights]);
  const across = layout ? Math.max(layout.fit, ...layout.pages.slice(near[0] - 1, near[1]).map((each) => each.width), layout.fit * zoom) + 2 * PAD : 0;

  return (
    <div
      ref={scroller}
      role="region"
      aria-label="PDF pages"
      tabIndex={0}
      onScroll={onScroll}
      className={cn("min-h-0 flex-1 overflow-x-auto overflow-y-scroll overscroll-contain bg-sunk outline-none", !ready && "invisible")}
    >
      <Document file={file} options={pdfOptions} suspense={false} loading={null} error={null} noData={null} onLoadSuccess={onLoad} onLoadError={onFail} onPassword={onFail}>
        {layout && (
          <div className="relative" style={{ width: across, height: layout.height }}>
            {layout.pages.map((each, index) => (
              <Sheet
                key={index}
                {...each}
                number={index + 1}
                left={Math.max(PAD, (across - each.width) / 2)}
                fit={layout.fit}
                scale={layout.scale}
                drawn={index + 1 >= near[0] && index + 1 <= near[1]}
                current={index + 1 === page}
                state={states.get(index + 1)}
                // An undrawn page shows none, so it needn't render again when one changes.
                highlights={(index + 1 >= near[0] && index + 1 <= near[1] && byPage.get(index + 1)) || none}
                shown={index + 1 >= near[0] && index + 1 <= near[1] ? shown : null}
                boxing={boxing === "any" ? "drag" : boxing === index + 1 ? "keys" : null}
                onMark={onMark}
                onPick={onPick}
                onBox={onBox}
                onDrawn={onDrawn}
              />
            ))}
          </div>
        )}
      </Document>
    </div>
  );
}
