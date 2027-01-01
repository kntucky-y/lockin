"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { createClassNote, updateDocument } from "@/actions/documents";
import { FormDialog, useFormDialog } from "@/components/library/form-dialog";
import { useSave } from "@/components/library/use-save";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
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

export function DocumentList({ subjectId, subjects, documents }: { subjectId: string; subjects: Subject[]; documents: Row[] }) {
  const { busy, save } = useSave();
  const move = useSave();
  const dialog = useFormDialog();
  const [renaming, setRenaming] = useState<Row>();
  const newNote = useRef<HTMLButtonElement>(null);
  const [toast, setToast] = useState({ message: null as string | null, key: 0 });
  const say = (message: string | undefined) => setToast(({ key }) => ({ message: message ?? null, key: key + 1 }));

  const items = (document: Row) => [
    {
      id: "rename",
      label: "Rename",
      onSelect: () => {
        setRenaming(document);
        dialog.show();
      },
    },
    ...subjects
      .filter((subject) => subject.id !== subjectId)
      .map((subject) => ({
        id: subject.id,
        label: `Move to ${subject.name}`,
        onSelect: () =>
          move.save(
            () => updateDocument({ id: document.id, subjectId: subject.id }),
            (result) => {
              say(result.ok ? `Moved to ${subject.name}` : result.message);
              // The row and its menu button are gone, so focus needs somewhere to be.
              if (result.ok) newNote.current?.focus();
            },
          ),
      })),
  ];

  return (
    <>
      <div className="mt-3 mb-4 flex animate-rise gap-2 [animation-delay:80ms] min-[900px]:mb-8">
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
          New class note
        </Button>
      </div>

      {documents.length === 0 ? (
        <p className="animate-rise text-muted [animation-delay:160ms]">
          Nothing here yet. Start a class note and type keywords as you listen.
        </p>
      ) : (
        <ul aria-label="Documents" className="divide-y divide-border">
          {documents.map((document, index) => (
            <li
              key={document.id}
              className="flex animate-rise items-center gap-2 py-1"
              // A long list shouldn't keep its last rows waiting.
              style={{ animationDelay: `${160 + Math.min(index, 8) * 60}ms` }}
            >
              <Link href={`/d/${document.id}`} className="grid min-w-0 flex-1 rounded-control px-3 py-3 transition-colors duration-200 hover:bg-text/4">
                <strong className="text-base font-medium wrap-anywhere">{document.title}</strong>
                <small className="text-sm text-muted">{summary(document)}</small>
              </Link>
              <Menu label={`Options for ${document.title}`} items={items(document)} />
            </li>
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
