"use client";

import { ZoomIn, ZoomOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { PageStrip } from "@/components/study/page-strip";
import type { PaneHandle } from "@/components/study/pdf-pane";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { block } from "@/components/ui/waiting";
import { cn } from "@/lib/cn";
import { forgetPdf, loadPdf } from "@/lib/pdf-files";
import type { Doc, MarkState, PageMark } from "@/lib/types";

// PDF.js runs only in a browser.
const PdfPane = dynamic(() => import("@/components/study/pdf-pane").then((module) => module.PdfPane), { ssr: false });

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

type PdfSideProps = {
  handle: Ref<PaneHandle>;
  owner: string;
  doc: Doc;
  marks: PageMark[];
  onMark: (page: number, state: MarkState | null) => void;
  /** Each time another page is the one being read. */
  onPage: (page: number) => void;
  className?: string;
};

export function PdfSide({ handle, owner, doc, marks, onMark, onPage, className }: PdfSideProps) {
  const pageCount = doc.pageCount ?? 1;
  const [page, setPage] = useState(Math.min(doc.lastPage, pageCount));
  // Ahead of the render, for keys pressed quickly.
  const reading = useRef(page);
  const [zoom, setZoom] = useState(1);
  const [scan, setScan] = useState(false);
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
  const open = useCallback(() => setReady(true), []);
  async function retry() {
    setProgress(0);
    setReady(false);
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
      pane.current?.goTo(next, options);
    },
    [show],
  );
  useImperativeHandle(handle, () => ({ goTo, focus: () => pane.current?.focus() }), [goTo]);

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
          {!ready && (
            <div className="absolute inset-0 p-4">
              <p role="status" className="sr-only">
                Opening the PDF
              </p>
              <div aria-hidden="true" className={`${block} h-full`} />
              {progress > 0 && progress < 1 && (
                <p className="absolute inset-x-0 top-1/2 text-center text-sm tabular-nums">Opening, {Math.round(progress * 100)}%</p>
              )}
            </div>
          )}
          {file && <PdfPane handle={pane} file={file} marks={marks} page={page} zoom={zoom} onPage={show} onMark={onMark} onReady={open} onFail={fail} onScan={() => setScan(true)} />}
        </div>
      )}
    </section>
  );
}
