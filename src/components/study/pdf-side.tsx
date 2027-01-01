"use client";

import { ZoomIn, ZoomOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";
import type { Shown } from "@/components/study/highlight-layer";
import { Dots } from "@/components/study/dots";
import { PageStrip } from "@/components/study/page-strip";
import type { PaneHandle } from "@/components/study/pdf-pane";
import { SelectionBar } from "@/components/study/selection-bar";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { forgetPdf, loadPdf } from "@/lib/pdf-files";
import type { PageSelection } from "@/lib/selection";
import type { Color, Doc, MarkState, Note, PageMark } from "@/lib/types";

// PDF.js runs only in a browser.
const PdfPane = dynamic(() => import("@/components/study/pdf-pane").then((module) => module.PdfPane), { ssr: false });

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

type PdfSideProps = {
  handle: Ref<PaneHandle>;
  owner: string;
  doc: Doc;
  marks: PageMark[];
  highlights: Note[];
  shown: Shown;
  onMark: (page: number, state: MarkState | null) => void;
  /** Each time another page is the one being read. */
  onPage: (page: number) => void;
  onHighlight: (selection: PageSelection, color: Color, next?: { explain?: boolean; meaning?: string }) => void;
  onPick: (id: string) => void;
  scan: boolean;
  onScan: () => void;
  /** Whether the waiting screen has already shown the dots. */
  waited: boolean;
  className?: string;
};

export function PdfSide({ handle, owner, doc, marks, highlights, shown, onMark, onPage, onHighlight, onPick, scan, onScan, waited, className }: PdfSideProps) {
  const pageCount = doc.pageCount ?? 1;
  const [page, setPage] = useState(Math.min(doc.lastPage, pageCount));
  // Ahead of the render, for keys pressed quickly.
  const reading = useRef(page);
  const [zoom, setZoom] = useState(1);
  const [selection, setSelection] = useState<PageSelection | null>(null);
  // Explain uses the last one picked, so a second visit starts from the newest highlight's.
  const [color, setColor] = useState<Color>(() => highlights.reduce<Note | null>((last, note) => (last && last.createdAt > note.createdAt ? last : note), null)?.color ?? "yellow");
  const pane = useRef<PaneHandle>(null);

  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState(0);
  const [file, setFile] = useState<Blob | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    loadPdf(doc.id, owner, (share) => live && setProgress(share)).then(
      (blob) => live && setFile(blob),
      () => live && setFile("failed"),
    );
    return () => {
      live = false;
    };
  }, [doc.id, owner, attempt]);
  const fail = useCallback(() => setFile("failed"), []);
  const [ready, setReady] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const reveal = useCallback(() => setDrawn(true), []);
  // Where to go once the pages are laid out.
  const waiting = useRef<Parameters<PaneHandle["goTo"]> | null>(null);
  const open = useCallback(() => {
    setReady(true);
    if (waiting.current) pane.current?.goTo(...waiting.current);
    waiting.current = null;
  }, []);
  async function retry() {
    setProgress(0);
    setReady(false);
    setDrawn(false);
    setFile(null);
    // The kept copy may be what wouldn't open.
    await forgetPdf(doc.id, owner);
    setAttempt((attempt) => attempt + 1);
  }

  const show = useCallback(
    (next: number) => {
      if (next === reading.current) return;
      reading.current = next;
      setPage(next);
      onPage(next);
    },
    [onPage],
  );
  const goTo = useCallback<PaneHandle["goTo"]>(
    (next, options) => {
      show(next);
      if (ready) pane.current?.goTo(next, options);
      else waiting.current = [next, { ...options, jump: true }];
    },
    [show, ready],
  );
  useImperativeHandle(handle, () => ({ goTo, focus: () => pane.current?.focus() }), [goTo]);

  const unselect = useCallback(() => {
    getSelection()?.removeAllRanges();
    setSelection(null);
    pane.current?.focus();
  }, []);
  function highlight(color: Color, next?: { explain?: boolean; meaning?: string }) {
    if (!selection) return;
    setColor(color);
    unselect();
    onHighlight(selection, color, next);
  }

  function onKeyDown(event: KeyboardEvent) {
    // A held key would mark page after page.
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const state = ({ g: "got_it", l: "look_again" } as const)[event.key.toLowerCase()];
    if (!state || !ready) return;
    event.preventDefault();
    const at = reading.current;
    if (marks.find((mark) => mark.page === at)?.state !== state) onMark(at, state);
    if (at < pageCount) goTo(at + 1);
  }

  const at = ZOOMS.indexOf(zoom);
  const got = marks.filter((mark) => mark.state === "got_it").length;
  return (
    <section
      aria-label="PDF"
      onKeyDown={onKeyDown}
      className={cn("flex min-h-0 flex-col overflow-hidden rounded-pane border border-border bg-surface has-[[role=region]:focus-visible]:outline-2 has-[[role=region]:focus-visible]:outline-fill", className)}
    >
      <div className="border-b border-border px-4 pt-1 pb-3">
        <div className="flex items-center gap-3 text-sm">
          <span className="tabular-nums">
            Page {page} of {pageCount}
          </span>
          <span className="mr-auto text-muted">{got} got it</span>
          <div role="group" aria-label="Zoom" className="-mr-2 flex items-center">
            <Button variant="plain" aria-label="Zoom out" disabled={at === 0} onClick={() => setZoom(ZOOMS[at - 1]!)}>
              <ZoomOut {...icon} />
            </Button>
            <Button variant="plain" aria-label={`Fit to width, now ${zoom * 100}%`} onClick={() => setZoom(1)} className="min-w-14 px-1 tabular-nums">
              {zoom * 100}%
            </Button>
            <Button variant="plain" aria-label="Zoom in" disabled={at === ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[at + 1]!)}>
              <ZoomIn {...icon} />
            </Button>
          </div>
        </div>
        <PageStrip pageCount={pageCount} marks={marks} page={page} onGo={(next) => goTo(next, { jump: true })} />
        {scan && <p className="mt-3 text-sm text-muted">{"This PDF is a scan, so its text can't be selected. You can still mark pages and add keywords."}</p>}
      </div>
      {file === "failed" ? (
        <div role="alert" className="grid flex-1 animate-row place-content-center justify-items-center gap-4 bg-sunk p-6 text-center">
          <p className="max-w-[34ch]">{"This PDF couldn't be opened. Check your connection, then try again."}</p>
          <Button onClick={() => void retry()}>Try again</Button>
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col bg-sunk">
          {file && <PdfPane handle={pane} file={file} marks={marks} page={page} zoom={zoom} onPage={show} onMark={onMark} onReady={open} onFail={fail} onScan={onScan} highlights={highlights} shown={shown} onSelect={setSelection} onPick={onPick} onDrawn={reveal} />}
          {/* Where the first page will be, so its dots settle into it. */}
          <div className="pointer-events-none absolute inset-x-4 top-4 bottom-0 overflow-hidden rounded-t-[4px]">
            <Dots waiting={!drawn} already={waited} />
          </div>
          {!ready && (
            <p role="status" className="sr-only">
              Opening the PDF
            </p>
          )}
          {!ready && progress > 0 && progress < 1 && (
            <p className="absolute top-1/2 left-1/2 z-4 -translate-x-1/2 animate-arrive rounded-control bg-surface px-3 py-1.5 text-sm tabular-nums">Opening, {Math.round(progress * 100)}%</p>
          )}
          {selection && <SelectionBar selection={selection} color={color} onHighlight={highlight} onExplain={() => highlight(color, { explain: true })} onUse={(meaning) => highlight(color, { meaning })} onClose={unselect} />}
        </div>
      )}
    </section>
  );
}
