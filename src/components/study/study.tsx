"use client";

import { FileText, NotebookPen } from "lucide-react";
import { startTransition, useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { updateDocument } from "@/actions/documents";
import { KeywordList } from "@/components/study/keyword-list";
import type { PaneHandle } from "@/components/study/pdf-pane";
import { PdfSide } from "@/components/study/pdf-side";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { Toast } from "@/components/ui/toast";
import { applyPending } from "@/lib/apply-pending";
import { cn } from "@/lib/cn";
import { longDate } from "@/lib/dates";
import type { Outbox } from "@/lib/outbox";
import type { Change } from "@/lib/schemas";
import type { MarkState, Note, StudyData } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";
import { useToday } from "@/lib/use-today";

const LAST_PAGE_MS = 2000;

// The browser's Back shows the page Next kept, whose data is older than what was written on it since.
const latest = new WeakMap<StudyData, StudyData>();

/** Saves the page being read once the reader has stayed on it, or has left. */
function useLastPage(id: string, onChange: (page: number) => void) {
  const waiting = useRef<{ page: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const send = useCallback(() => {
    if (!waiting.current) return;
    const { page, timer } = waiting.current;
    clearTimeout(timer);
    waiting.current = null;
    // Only a place to come back to, so one that isn't saved is no loss worth a message.
    updateDocument({ id, lastPage: page }).catch(() => {});
  }, [id]);
  useEffect(() => send, [send]);
  return useCallback(
    (page: number) => {
      onChange(page);
      clearTimeout(waiting.current?.timer);
      waiting.current = { page, timer: setTimeout(send, LAST_PAGE_MS) };
    },
    [onChange, send],
  );
}

// The only place that changes this document's notes and marks.
export function Study({ owner, data }: { owner: string; data: StudyData }) {
  const { push, outbox } = useAutosave();
  const [study, setStudy] = useState(() => latest.get(data) ?? data);
  useEffect(() => void latest.set(data, study), [data, study]);

  // Unsent changes are newer than what the server sent. On a page load, the queue is only known after it appears.
  const [applied, setApplied] = useState<Outbox | null>(null);
  if (outbox && outbox !== applied) {
    setApplied(outbox);
    setStudy(applyPending(study, outbox.pending(data.doc.id)));
  }

  const [deleted, setDeleted] = useState({ note: null as Note | null, key: 0 });
  const heading = useRef<HTMLHeadingElement>(null);
  const pdf = useRef<PaneHandle>(null);
  // Which one a phone shows. Larger screens show both.
  const [side, setSide] = useState<"pdf" | "notes">("pdf");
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
  const mark = useCallback((page: number, state: MarkState | null) => change({ type: "markPage", documentId, page, state }), [change, documentId]);
  // Kept here too, for coming back to this screen with the browser's Back.
  const read = useLastPage(
    documentId,
    useCallback((lastPage: number) => setStudy((study) => ({ ...study, doc: { ...study.doc, lastPage } })), []),
  );

  function onNotesKey(event: KeyboardEvent) {
    if (event.key !== "Escape" || !(event.target as Element).matches("textarea, input")) return;
    // Drawn first, since a phone's hidden side can't take focus.
    flushSync(() => setSide("pdf"));
    pdf.current?.focus();
  }

  const { isPdf } = data.doc;
  const notes = (
    <>
      <h1 className="animate-row text-[28px] leading-tight font-semibold tracking-tight wrap-anywhere">{study.doc.title}</h1>
      {/* Only the browser knows which day that was here, so the line waits for it. */}
      <p className="mt-1 mb-8 min-h-[1lh] text-sm text-muted">
        {inBrowser && <span className="block animate-arrive">{longDate(study.doc.createdAt)}</span>}
      </p>
      <KeywordList
        documentId={documentId}
        notes={study.notes.filter((note) => note.page === null)}
        onSave={(note, delayMs) => change({ type: "saveNote", note }, delayMs)}
        onDelete={remove}
        autoFocus={!isPdf}
        heading={heading}
      />
    </>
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
        {toast}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex flex-col">
      {/* On a phone both lie in the same place. The hidden one keeps its size, and so where it was scrolled to. */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3 px-3 pb-3 max-[899px]:*:[grid-area:1/1] min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <PdfSide handle={pdf} owner={owner} doc={study.doc} marks={study.marks} onMark={mark} onPage={read} className={cn("animate-row", side !== "pdf" && "max-[899px]:invisible")} />
        <section
          aria-label="Notes"
          onKeyDown={onNotesKey}
          className={cn("animate-row overflow-y-auto rounded-pane border border-border bg-surface px-4 py-4 [animation-delay:80ms] min-[900px]:px-8 min-[900px]:py-6", side !== "notes" && "max-[899px]:invisible")}
        >
          {notes}
        </section>
      </div>
      <nav aria-label="Study views" className="flex gap-2 border-t border-border bg-surface px-3 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] min-[900px]:hidden">
        {(["pdf", "notes"] as const).map((each) => (
          <Button key={each} variant="plain" aria-pressed={side === each} onClick={() => setSide(each)} className="flex-1 aria-pressed:bg-accent aria-pressed:font-medium">
            {each === "pdf" ? <FileText {...icon} /> : <NotebookPen {...icon} />}
            {each === "pdf" ? "PDF" : "Notes"}
          </Button>
        ))}
      </nav>
      {toast}
    </div>
  );
}
