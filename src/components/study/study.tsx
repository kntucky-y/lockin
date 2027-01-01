"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { KeywordList } from "@/components/study/keyword-list";
import { Toast } from "@/components/ui/toast";
import { applyPending } from "@/lib/apply-pending";
import { longDate } from "@/lib/dates";
import type { Outbox } from "@/lib/outbox";
import type { Change } from "@/lib/schemas";
import type { Note, StudyData } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";
import { useToday } from "@/lib/use-today";

// The browser's Back shows the page Next kept, whose data is older than what was written on it since.
const latest = new WeakMap<StudyData, StudyData>();

// The only place that changes this document's notes.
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
  const inBrowser = useToday() !== null;

  function change(next: Change, delayMs?: number) {
    push(owner, next, delayMs);
    setStudy((study) => applyPending(study, [next]));
  }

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

  const { note } = deleted;
  return (
    <div className="mx-auto max-w-[720px]">
      <h1 className="animate-row text-[28px] leading-tight font-semibold tracking-tight wrap-anywhere">{study.doc.title}</h1>
      {/* Only the browser knows which day that was here, so the line waits for it. */}
      <p className="mt-1 mb-8 min-h-[1lh] text-sm text-muted">
        {inBrowser && <span className="block animate-arrive">{longDate(study.doc.createdAt)}</span>}
      </p>
      <KeywordList
        documentId={data.doc.id}
        notes={study.notes.filter((note) => note.page === null)}
        onSave={(note, delayMs) => change({ type: "saveNote", note }, delayMs)}
        onDelete={remove}
        heading={heading}
      />
      <Toast
        key={deleted.key}
        message={note && "Note deleted"}
        action={{ label: "Undo", onClick: () => note && undo(note) }}
        onClose={() => setDeleted(({ key }) => ({ note: null, key }))}
      />
    </div>
  );
}
