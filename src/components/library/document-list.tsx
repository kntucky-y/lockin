"use client";

import { FileText, FileUp, FolderInput, NotebookPen, Pencil, SquarePen, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, ViewTransition, type RefObject } from "react";
import { createClassNote, deleteDocument, updateDocument } from "@/actions/documents";
import { FormDialog, useFormDialog } from "@/components/library/form-dialog";
import { DropArea, ImportDialog, useImport } from "@/components/library/import-dialog";
import { STRIP_WIDTH, UploadRow } from "@/components/library/upload-row";
import { useSave } from "@/components/library/use-save";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { icon } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { Toast } from "@/components/ui/toast";
import { StripBars } from "@/components/strip-bars";
import { deleteQuestion } from "@/lib/delete-question";
import { classNoteTitle } from "@/lib/dates";
import { remember } from "@/lib/opening";
import { forgetPdf } from "@/lib/pdf-files";
import type { listDocuments } from "@/lib/queries";
import type { Subject } from "@/lib/types";
import { stripBars } from "@/lib/strip";
import { onFinished, useUploads, type Upload } from "@/lib/uploads";
import { useAutosave } from "@/lib/use-autosave";
import { useSlide } from "@/lib/use-slide";

type Row = Awaited<ReturnType<typeof listDocuments>>[number];

function summary({ isPdf, pageCount, marks, noteCount, toExplain }: Row): string {
  const what = isPdf
    ? `PDF, ${marks.filter((mark) => mark.state === "got_it").length} of ${pageCount} pages`
    : `${noteCount} ${noteCount === 1 ? "keyword" : "keywords"}`;
  return toExplain ? `${what}, ${toExplain} to explain` : what;
}

type RowProps = {
  item: Row;
  upload: Upload | undefined;
  delay: number;
  targets: Subject[];
  fallback: RefObject<HTMLButtonElement | null>;
  onRename: () => void;
  onDelete: () => void;
  onImport: () => void;
  say: (message: string | undefined) => void;
};

// Each row saves on its own, so one move never holds back another.
function DocumentRow({ item, upload, delay, targets, fallback, onRename, onDelete, onImport, say }: RowProps) {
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
        {item.ready ? (
          <>
            <Link href={`/d/${item.id}`} transitionTypes={["screen"]} className="flex min-w-0 flex-1 gap-3 rounded-control px-3 py-3 transition-colors duration-200 hover:bg-text/4">
              {/* As tall as the title's first line, to sit level with it. */}
              <span className="flex h-[1lh] shrink-0 items-center text-base text-muted">
                <Kind {...icon} />
              </span>
              <span className="grid min-w-0 flex-1 items-center gap-x-6 gap-y-2 min-[900px]:grid-cols-[minmax(0,1fr)_auto]">
                <span className="grid min-w-0">
                {/* Keyed, so a new name fades in. */}
                <strong key={item.title} className="animate-arrive text-base font-medium wrap-anywhere">{item.title}</strong>
                <small className="flex items-center gap-2 text-sm text-muted">
                  {busy && <span aria-hidden="true" className="size-3 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />}
                  <span className="min-w-0 wrap-anywhere">{busy ? `Moving to ${to}` : summary(item)}</span>
                </small>
                </span>
                {item.isPdf && <StripBars className="h-5 min-[900px]:w-[220px]" bars={stripBars(item.pageCount ?? 1, item.marks, STRIP_WIDTH)} />}
              </span>
            </Link>
            <Menu
              label={`Options for ${item.title}`}
              items={[
                { id: "rename", label: "Rename", icon: <Pencil {...icon} />, onSelect: onRename },
                ...(busy ? [] : moves),
                { id: "delete", label: "Delete", icon: <Trash2 {...icon} />, onSelect: onDelete },
              ]}
            />
          </>
        ) : (
          <UploadRow item={item} upload={upload} onChoose={onImport} />
        )}
      </li>
    </ViewTransition>
  );
}

type DocumentListProps = { owner: string; subject: Subject; subjects: Subject[]; documents: Row[] };

export function DocumentList({ owner, subject, subjects, documents }: DocumentListProps) {
  const subjectId = subject.id;
  const { outbox } = useAutosave();
  const uploads = useUploads();
  const importing = useImport(owner, subjectId);
  const { busy, save } = useSave();
  const router = useRouter();
  const dialog = useFormDialog();
  const [renaming, setRenaming] = useState<Row>();
  const deletion = useFormDialog();
  const [deleting, setDeleting] = useState<Row>();
  const importButton = useRef<HTMLButtonElement>(null);
  const [opened] = useState(() => new Set(documents.map((item) => item.id)));
  const [toast, setToast] = useState({ message: null as string | null, key: 0 });
  // A new key only for a new message, so a closing one stays to fade out.
  const say = (message: string | undefined) => setToast(({ key }) => ({ message: message ?? null, key: message ? key + 1 : key }));

  useEffect(() => documents.forEach(remember), [documents]);

  const list = useRef<HTMLUListElement>(null);
  useSlide(list);

  useEffect(
    () =>
      onFinished((input) => {
        // Not away from another subject, or from something half typed.
        if (input.subjectId === subjectId && !document.querySelector("dialog[open]")) router.push(`/d/${input.id}`, { transitionTypes: ["screen"] });
      }),
    [router, subjectId],
  );

  const targets = subjects.filter((subject) => subject.id !== subjectId);

  return (
    <>
      <div className="mt-3 mb-4 flex animate-arrive flex-wrap gap-2 min-[900px]:mb-8">
        <Button ref={importButton} data-tour="import" onClick={() => importing.open()}>
          <FileUp {...icon} />
          Import PDF
        </Button>
        <Button
          data-tour="class-note"
          variant="quiet"
          busy={busy}
          onClick={(event) => {
            // The second click of a double click can arrive after the first note is already saved.
            if (event.detail > 1) return;
            save(
              () => createClassNote({ subjectId, title: classNoteTitle() }),
              (result) => {
                if (!result.ok) say(result.message);
                else if ("id" in result && result.id) {
                  remember({ id: result.id, isPdf: false, subjectId });
                  router.push(`/d/${result.id}`, { transitionTypes: ["screen"] });
                }
              },
            );
          }}
        >
          <SquarePen {...icon} />
          New class note
        </Button>
      </div>

      {documents.length === 0 ? (
        <div className="grid animate-row gap-4">
          <p className="text-muted">Nothing here yet. Import a PDF, or start a class note and type keywords as you listen.</p>
          <DropArea busy={importing.busy} over={importing.over} take={importing.take} />
        </div>
      ) : (
        <ul ref={list} aria-label="Documents" className="divide-y divide-border">
          {documents.map((item, index) => (
            <DocumentRow
              key={item.id}
              item={item}
              upload={uploads.get(item.id)}
              // Only the opening staggers: a long list, or a row added later, shouldn't wait.
              delay={opened.has(item.id) ? Math.min(index, 8) * 60 : 0}
              targets={targets}
              fallback={importButton}
              say={say}
              onRename={() => {
                setRenaming(item);
                dialog.show();
              }}
              onDelete={() => {
                setDeleting(item);
                deletion.show();
              }}
              onImport={() => importing.open(item)}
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
      <FormDialog
        dialog={deletion}
        title={deleting ? deleteQuestion(deleting.title, { note: deleting.noteCount }) : ""}
        submitLabel="Delete"
        danger
        action={async () => {
          const id = deleting?.id ?? "";
          const result = await deleteDocument(id);
          if (result.ok) {
            // Nothing left here may try to save into it, or open it.
            outbox?.dropDocument(id);
            void forgetPdf(id, owner);
          }
          return result;
        }}
        // The button that opened this went with the row.
        onClosed={() => document.activeElement === document.body && importButton.current?.focus()}
      >
        {() => <p className="text-muted">{"You can't undo this."}</p>}
      </FormDialog>
      <ImportDialog {...importing} subject={subject.name} />
      <Toast key={toast.key} message={toast.message} onClose={() => say(undefined)} />
    </>
  );
}
