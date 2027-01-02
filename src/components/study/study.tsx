"use client";

import { Eye, EyeOff, FileText, NotebookPen, ScrollText } from "lucide-react";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { updateDocument } from "@/actions/documents";
import type { Shown } from "@/components/study/highlight-layer";
import { KeywordList } from "@/components/study/keyword-list";
import { LockIn, LockInButton, type LockInHandle } from "@/components/study/lock-in";
import { NoteList } from "@/components/study/note-list";
import type { PaneHandle } from "@/components/study/pdf-pane";
import { PageSummary } from "@/components/study/page-summary";
import { PdfSide, type Marked } from "@/components/study/pdf-side";
import { Button, buttonLook } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { Toast } from "@/components/ui/toast";
import { applyPending } from "@/lib/apply-pending";
import { cn } from "@/lib/cn";
import { longDate } from "@/lib/dates";
import { carryMark, carryPage, carryUntil, isWaiting, remember } from "@/lib/opening";
import { drawnPage, shrink } from "@/lib/page-pictures";
import { keepPicture } from "@/lib/pdf-files";
import type { Outbox } from "@/lib/outbox";
import type { Change } from "@/lib/schemas";
import type { Color, MarkState, Note, StudyData } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";
import { useToday } from "@/lib/use-today";

const LAST_PAGE_MS = 2000;

// How a phone's two sides change places. Only leaving waits to hide, since a side still hidden can't take focus.
const sideIn = "max-[899px]:transition-[opacity,translate] max-[899px]:duration-200 max-[899px]:ease-soft";
const sideOut = "max-[899px]:invisible max-[899px]:translate-y-2 max-[899px]:opacity-0 max-[899px]:transition-[opacity,translate,visibility] max-[899px]:duration-200 max-[899px]:ease-soft";

// The browser's Back shows the page Next kept, whose data is older than what was written on it since.
const latest = new WeakMap<StudyData, StudyData>();

/** Saves the page being read, with a picture of it, once the reader has stayed on it or has left. */
function useLastPage(owner: string, id: string, onChange: (page: number) => void) {
  const waiting = useRef<{ page: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const reading = useRef(0);
  const pictured = useRef(0);
  const send = useCallback(() => {
    clearTimeout(waiting.current?.timer);
    waiting.current = null;
    const page = reading.current;
    const canvas = drawnPage(page);
    const picture = canvas && shrink(canvas);
    if (picture) pictured.current = page;
    const saving = updateDocument({ id, lastPage: page });
    // Not without the server's yes, or one could be kept here after signing out.
    carryUntil(keepPicture(id, owner, page, saving.then((result) => (result.ok ? picture : null))));
    // Only a place to come back to, so one that isn't saved is no loss worth a message.
    saving.catch(() => {});
  }, [id, owner]);
  // A layout effect, since the drawn page is emptied before any other kind runs.
  useLayoutEffect(
    () => () => {
      // A slow PDF can be drawn only after its page was saved.
      if (waiting.current || (pictured.current !== reading.current && drawnPage(reading.current))) send();
    },
    [send],
  );
  return useCallback(
    (page: number) => {
      reading.current = page;
      carryPage(id, page);
      onChange(page);
      clearTimeout(waiting.current?.timer);
      waiting.current = { page, timer: setTimeout(send, LAST_PAGE_MS) };
    },
    [id, onChange, send],
  );
}

// The only place that changes this document's notes and marks.
export function Study({ owner, data }: { owner: string; data: StudyData }) {
  const { push, outbox } = useAutosave();
  const [waited] = useState(() => isWaiting(data.doc.id));
  const [study, setStudy] = useState(() => latest.get(data) ?? data);
  useEffect(() => void latest.set(data, study), [data, study]);
  useEffect(() => remember(data.doc), [data.doc]);

  // Unsent changes are newer than what the server sent. On a page load, the queue is only known after it appears.
  const [applied, setApplied] = useState<Outbox | null>(null);
  if (outbox && outbox !== applied) {
    setApplied(outbox);
    setStudy(applyPending(study, outbox.pending(data.doc.id)));
  }

  const [deleted, setDeleted] = useState({ note: null as Note | null, key: 0 });
  const heading = useRef<HTMLHeadingElement>(null);
  const pdf = useRef<PaneHandle>(null);
  const lock = useRef<LockInHandle>(null);
  // Which one a phone shows. Larger screens show both.
  const [side, setSide] = useState<"pdf" | "notes">("pdf");
  const [shown, setShown] = useState<Shown>(null);
  const show = useCallback((id: string) => setShown((shown) => ({ id, key: (shown?.key ?? 0) + 1 })), []);
  const [scan, setScan] = useState(false);
  // The meanings covered when Hide was pressed, and not shown since. One written later is open, even as it is typed.
  const [covers, setCovers] = useState<ReadonlySet<string>>(new Set());
  const hiding = study.notes.some((note) => covers.has(note.id));
  const inBrowser = useToday() !== null;

  const change = useCallback(
    (next: Change, delayMs?: number) => {
      push(owner, next, delayMs);
      setStudy((study) => applyPending(study, [next]));
    },
    [push, owner],
  );

  function remove(note: Note) {
    const gone: Change = { type: "deleteNote", id: note.id, documentId: note.documentId };
    push(owner, gone);
    // A transition, so the row fades out.
    startTransition(() => setStudy((study) => applyPending(study, [gone])));
    setDeleted(({ key }) => ({ note, key: key + 1 }));
  }

  function undo(note: Note) {
    change({ type: "saveNote", note, restore: { step: note.step, dueOn: note.dueOn } });
    heading.current?.focus({ preventScroll: true });
  }

  const documentId = data.doc.id;
  const mark = useCallback(
    (page: number, state: MarkState | null) => {
      carryMark(documentId, page, state);
      change({ type: "markPage", documentId, page, state });
    },
    [change, documentId],
  );
  // Kept here too, for coming back to this screen with the browser's Back.
  const read = useLastPage(
    owner,
    documentId,
    useCallback((lastPage: number) => setStudy((study) => ({ ...study, doc: { ...study.doc, lastPage } })), []),
  );
  // Opening it is reading it, even for someone who then stays on that page.
  const opened = useRef(study.doc.lastPage);
  useEffect(() => read(opened.current), [read]);

  const highlights = useMemo(() => study.notes.filter((note) => note.page !== null), [study.notes]);
  const highlight = useCallback(
    ({ page, term, rects }: Marked, color: Color, { explain = false, meaning = "", boxed = false } = {}) => {
      const id = crypto.randomUUID();
      const note = { id, documentId, term, meaning, color, page, rects, boxed, createdAt: new Date().toISOString() };
      // Drawn first, so the cursor has somewhere to go, and while still in the tap a phone needs to open its keyboard.
      flushSync(() => {
        change({ type: "saveNote", note });
        show(id);
        if (explain) setSide("notes");
      });
      if (explain) document.getElementById(`note-${id}`)?.querySelector("textarea")?.focus({ preventScroll: true });
    },
    [change, documentId, show],
  );
  const pick = useCallback(
    (id: string) => {
      show(id);
      setSide("notes");
    },
    [show],
  );
  function goTo(note: Note) {
    flushSync(() => {
      show(note.id);
      setSide("pdf");
    });
    pdf.current?.goTo(note.page!, { at: note.rects?.[0] });
  }

  const covered = (note: Note) => covers.has(note.id);
  function uncover(id: string) {
    flushSync(() => setCovers(new Set([...covers].filter((each) => each !== id))));
    document.querySelector<HTMLElement>(`#note-${id} [data-meaning]`)?.focus();
  }

  // A search result leads to one note, or to a page's summary. Its address is used once, so a reload later opens the page being read.
  useEffect(() => {
    const page = Number(location.hash.match(/^#page-(\d{1,4})$/)?.[1]);
    if (page >= 1 && page <= (data.doc.pageCount ?? 0)) {
      const timer = setTimeout(() => {
        history.replaceState(null, "", location.pathname);
        // Drawn first, since its summary is a field of its own.
        flushSync(() => {
          setSide("notes");
          pdf.current?.goTo(page, { jump: true });
        });
        document.querySelector<HTMLElement>('[data-tour="summary"] textarea')?.focus();
      });
      return () => clearTimeout(timer);
    }
    const id = location.hash.match(/^#note-([0-9a-f-]{36})$/)?.[1];
    const note = id && data.notes.find((note) => note.id === id);
    if (!note) return;
    // After the screen's own first focus, which this one replaces.
    const timer = setTimeout(() => {
      history.replaceState(null, "", location.pathname);
      flushSync(() => pick(note.id));
      if (note.page !== null) pdf.current?.goTo(note.page, { jump: true, at: note.rects?.[0] });
      document.querySelector<HTMLElement>(`#note-${id} textarea`)?.focus();
    });
    return () => clearTimeout(timer);
  }, [data, pick]);

  function onNotesKey(event: KeyboardEvent) {
    // In a dialog, Escape only closes it.
    if (event.key !== "Escape" || (event.target as Element).closest("dialog")) return;
    // Drawn first, since a phone's hidden side can't take focus.
    flushSync(() => setSide("pdf"));
    pdf.current?.focus();
  }

  const { isPdf } = data.doc;
  const notes = (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className="min-w-0 animate-row text-[28px] leading-tight font-semibold tracking-tight wrap-anywhere">{study.doc.title}</h1>
        {/* The button is put away by then, so focus goes on to Stop. */}
        <LockInButton onStart={(minutes) => lock.current?.start(minutes)} onClosed={() => lock.current?.focus()} />
      </div>
      {/* Only the browser knows which day that was here, so the line waits for it. */}
      <div className="mb-3 flex min-h-11 items-center gap-1 min-[900px]:mb-5 min-[900px]:min-h-9">
        <p className="mr-auto text-sm text-muted">{inBrowser && <span className="block animate-arrive">{longDate(study.doc.createdAt)}</span>}</p>
        <Link data-tour="sheet" data-quiet="" href={`/d/${documentId}/sheet`} transitionTypes={["screen"]} aria-label="Study sheet" title="Study sheet" className={buttonLook("plain", "shrink-0 text-sm last:-mr-3 max-sm:min-w-11")}>
          <ScrollText {...icon} />
          <span className="max-sm:hidden">Study sheet</span>
        </Link>
        {study.notes.some((note) => note.meaning.trim()) && (
          <Button
            data-tour="hide"
            variant="plain"
            className="-mr-3 shrink-0 text-sm"
            onClick={() => setCovers(new Set(hiding ? [] : study.notes.filter((note) => note.meaning.trim()).map((note) => note.id)))}
          >
            {hiding ? <Eye {...icon} /> : <EyeOff {...icon} />}
            {hiding ? "Show all" : "Hide meanings"}
          </Button>
        )}
      </div>
      {isPdf && (
        <div className="mb-8">
          <PageSummary
            page={Math.min(study.doc.lastPage, study.doc.pageCount ?? 1)}
            summaries={study.summaries}
            onSave={(page, body, delayMs) => change({ type: "saveSummary", documentId, page, body }, delayMs)}
          />
          <NoteList notes={highlights} shown={shown} onSave={(note, delayMs) => change({ type: "saveNote", note }, delayMs)} onDelete={remove} covered={covered} onUncover={uncover} onGo={goTo} heading={heading} />
          {highlights.length === 0 && !scan && <p className="text-muted">Select text in the PDF to make your first note.</p>}
        </div>
      )}
      <KeywordList
        documentId={documentId}
        notes={study.notes.filter((note) => note.page === null)}
        onSave={(note, delayMs) => change({ type: "saveNote", note }, delayMs)}
        onDelete={remove}
        covered={covered}
        onUncover={uncover}
        shown={shown}
        autoFocus={!isPdf}
        heading={heading}
      />
    </>
  );

  const lockIn = inBrowser && (
    <LockIn
      handle={lock}
      owner={owner}
      documentId={documentId}
      got={study.marks.filter((mark) => mark.state === "got_it").map((mark) => mark.page)}
      explained={study.notes.filter((note) => note.meaning.trim()).map((note) => note.id)}
      onLost={() => {
        // On a phone showing the PDF, the button is out of sight and can't take it.
        document.querySelector<HTMLElement>('[data-tour="lock-in"]')?.focus();
        if (document.activeElement === document.body) pdf.current?.focus();
      }}
    />
  );

  const { note } = deleted;
  const toast = (
    <Toast
      key={deleted.key}
      message={note && "Note deleted"}
      action={{ label: "Undo", onClick: () => note && undo(note) }}
      onClose={() => setDeleted(({ key }) => ({ note: null, key }))}
    />
  );

  if (!isPdf) {
    return (
      <div className="mx-auto max-w-[720px]">
        {notes}
        {lockIn}
        {toast}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex flex-col">
      {/* On a phone both lie in the same place. The hidden one keeps its size, and so where it was scrolled to. */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3 px-3 pb-3 max-[899px]:*:[grid-area:1/1] min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <PdfSide handle={pdf} owner={owner} doc={study.doc} marks={study.marks} onMark={mark} onPage={read} highlights={highlights} shown={shown} onHighlight={highlight} onPick={pick} scan={scan} onScan={() => setScan(true)} waited={waited} className={cn(!waited && "animate-rise", side === "pdf" ? sideIn : sideOut)} />
        <section
          aria-label="Notes"
          onKeyDown={onNotesKey}
          className={cn("overflow-y-auto rounded-pane border border-border bg-surface px-4 py-4 min-[900px]:px-8 min-[900px]:py-6", !waited && "animate-rise [animation-delay:80ms]", side === "notes" ? sideIn : sideOut)}
        >
          {notes}
        </section>
      </div>
      <nav aria-label="Study views" className="flex gap-2 border-t border-border bg-surface px-3 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] min-[900px]:hidden">
        {(["pdf", "notes"] as const).map((each) => (
          <Button key={each} data-tour={`${each}-tab`} variant="plain" aria-pressed={side === each} onClick={() => setSide(each)} className="flex-1 aria-pressed:bg-accent aria-pressed:font-medium">
            {each === "pdf" ? <FileText {...icon} /> : <NotebookPen {...icon} />}
            {each === "pdf" ? "PDF" : "Notes"}
          </Button>
        ))}
      </nav>
      {lockIn}
      {toast}
    </div>
  );
}
