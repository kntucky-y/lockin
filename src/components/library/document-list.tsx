"use client";

import { FileText, FolderInput, NotebookPen, Pencil, SquarePen } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, ViewTransition, type RefObject } from "react";
import { createClassNote, updateDocument } from "@/actions/documents";
import { FormDialog, useFormDialog } from "@/components/library/form-dialog";
import { useSave } from "@/components/library/use-save";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { icon } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { Toast } from "@/components/ui/toast";
import { classNoteTitle } from "@/lib/dates";
import type { listDocuments } from "@/lib/queries";
import type { Subject } from "@/lib/types";

type Row = Awaited<ReturnType<typeof listDocuments>>[number];

function summary({ isPdf, pageCount, marks, noteCount, toExplain }: Row): string {
  const what = isPdf
    ? `PDF, ${marks.filter((mark) => mark.state === "got_it").length} of ${pageCount} pages`
    : `${noteCount} ${noteCount === 1 ? "keyword" : "keywords"}`;
  return toExplain ? `${what}, ${toExplain} to explain` : what;
}

type RowProps = {
  item: Row;
  delay: number;
  targets: Subject[];
  fallback: RefObject<HTMLButtonElement | null>;
  onRename: () => void;
  say: (message: string | undefined) => void;
};

// Each row saves on its own, so one move never holds back another.
function DocumentRow({ item, delay, targets, fallback, onRename, say }: RowProps) {
  const { busy, save } = useSave();
  const [to, setTo] = useState("");
  const row = useRef<HTMLLIElement>(null);

  // Runs before the row leaves the page. Focus moves only if it would be lost with it.
  useLayoutEffect(() => {
    const element = row.current;
    const next = fallback.current;
    return () => {
      if (element?.contains(document.activeElement)) next?.focus();
    };
  }, [fallback]);

  const moves = targets.map((subject) => ({
    id: subject.id,
    label: `Move to ${subject.name}`,
    icon: <FolderInput {...icon} />,
    onSelect: () => {
      setTo(subject.name);
      save(
        () => updateDocument({ id: item.id, subjectId: subject.id }),
        (result) => say(result.ok ? `Moved to ${subject.name}` : result.message),
      );
    },
  }));

  const Kind = item.isPdf ? FileText : NotebookPen;

  // Only its leaving needs a picture of it: what stays moves as itself, so it still takes clicks.
  return (
    <ViewTransition exit="fade-out" default="none">
      <li ref={row} aria-busy={busy} className="flex animate-row items-center gap-2 py-1" style={{ animationDelay: `${delay}ms` }}>
        <Link href={`/d/${item.id}`} className="flex min-w-0 flex-1 gap-3 rounded-control px-3 py-3 transition-colors duration-200 hover:bg-text/4">
          {/* As tall as the title's first line, to sit level with it. */}
          <span className="flex h-[1lh] shrink-0 items-center text-base text-muted">
            <Kind {...icon} />
          </span>
          <span className="grid min-w-0">
            {/* Keyed, so a new name fades in. */}
            <strong key={item.title} className="animate-arrive text-base font-medium wrap-anywhere">{item.title}</strong>
            <small className="flex items-center gap-2 text-sm text-muted">
              {busy && <span aria-hidden="true" className="size-3 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />}
              <span className="min-w-0 wrap-anywhere">{busy ? `Moving to ${to}` : summary(item)}</span>
            </small>
          </span>
        </Link>
        <Menu label={`Options for ${item.title}`} items={[{ id: "rename", label: "Rename", icon: <Pencil {...icon} />, onSelect: onRename }, ...(busy ? [] : moves)]} />
      </li>
    </ViewTransition>
  );
}

export function DocumentList({ subjectId, subjects, documents }: { subjectId: string; subjects: Subject[]; documents: Row[] }) {
  const { busy, save } = useSave();
  const dialog = useFormDialog();
  const [renaming, setRenaming] = useState<Row>();
  const newNote = useRef<HTMLButtonElement>(null);
  const [opened] = useState(() => new Set(documents.map((item) => item.id)));
  const [toast, setToast] = useState({ message: null as string | null, key: 0 });
  // A new key only for a new message, so a closing one stays to fade out.
  const say = (message: string | undefined) => setToast(({ key }) => ({ message: message ?? null, key: message ? key + 1 : key }));

  const list = useRef<HTMLUListElement>(null);
  const tops = useRef(new Map<HTMLElement, number>());
  // Rows that stayed slide from where they were: into a gap once it has faded, or down for a new one.
  useLayoutEffect(() => {
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const closing = rows.length < tops.current.size;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map(rows.map((row) => [row, row.offsetTop]));
    for (const [row, top] of next) {
      const was = tops.current.get(row);
      if (still || was === undefined || was === top) continue;
      row.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], {
        duration: 250,
        delay: closing ? 150 : 0,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      });
    }
    tops.current = next;
  });

  const targets = subjects.filter((subject) => subject.id !== subjectId);

  return (
    <>
      <div className="mt-3 mb-4 flex animate-arrive gap-2 min-[900px]:mb-8">
        <Button
          ref={newNote}
          busy={busy}
          onClick={(event) => {
            // The second click of a double click can arrive after the first note is already saved.
            if (event.detail > 1) return;
            save(
              () => createClassNote({ subjectId, title: classNoteTitle() }),
              (result) => {
                if (!result.ok) say(result.message);
              },
            );
          }}
        >
          <SquarePen {...icon} />
          New class note
        </Button>
      </div>

      {documents.length === 0 ? (
        <p className="animate-row text-muted">
          Nothing here yet. Start a class note and type keywords as you listen.
        </p>
      ) : (
        <ul ref={list} aria-label="Documents" className="divide-y divide-border">
          {documents.map((item, index) => (
            <DocumentRow
              key={item.id}
              item={item}
              // Only the opening staggers: a long list, or a row added later, shouldn't wait.
              delay={opened.has(item.id) ? Math.min(index, 8) * 60 : 0}
              targets={targets}
              fallback={newNote}
              say={say}
              onRename={() => {
                setRenaming(item);
                dialog.show();
              }}
            />
          ))}
        </ul>
      )}
      <FormDialog
        dialog={dialog}
        title="Rename"
        submitLabel="Save"
        action={(form) => updateDocument({ id: renaming?.id ?? "", title: String(form.get("title")) })}
      >
        {(errors) => <TextField label="Title" name="title" defaultValue={renaming?.title} error={errors.title} autoComplete="off" />}
      </FormDialog>
      <Toast key={toast.key} message={toast.message} onClose={() => say(undefined)} />
    </>
  );
}
