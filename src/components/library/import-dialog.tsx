"use client";

import { FileUp } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useFormDialog } from "@/components/library/form-dialog";
import { useSave } from "@/components/library/use-save";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { icon } from "@/components/ui/icon";
import { failed } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import { messageFor } from "@/lib/import-problems";
import { checkPdf, titleFor } from "@/lib/pdf-files";
import { beginUpload } from "@/lib/uploads";

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

type Target = { id: string; title: string };

export function useImport(owner: string, subjectId: string) {
  const dialog = useFormDialog();
  const { busy, save } = useSave();
  const [problem, setProblem] = useState<string | null>(null);
  // An upload that stopped keeps its row and its name.
  const [again, setAgain] = useState<Target>();
  const [over, setOver] = useState(false);

  function open(target?: Target) {
    setAgain(target);
    setProblem(null);
    dialog.show();
  }

  function take(files: FileList | null, target = again) {
    const file = files?.[0];
    if (!file || busy) return;
    if (!dialog.open) open(target);
    if (files.length > 1) return setProblem("Import one PDF at a time.");
    setProblem(null);
    save(
      async () => {
        const checked = await checkPdf(file);
        if (!checked.ok) return failed(messageFor(checked.problem, file.size));
        const { id, title } = target ?? { id: crypto.randomUUID(), title: titleFor(file.name) };
        return beginUpload(owner, { id, subjectId, title, pageCount: checked.pageCount, fileSize: file.size }, file, checked.picture);
      },
      (result) => {
        if (result.ok) dialog.hide();
        else setProblem(result.message ?? Object.values(result.fields ?? {})[0] ?? null);
      },
    );
  }

  const left = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(left.current), []);
  // The whole window takes a file, or a near miss would make the browser leave the app to show it.
  useEffect(() => {
    function dragOver(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setOver(true);
      // A drag that leaves the window ends in silence. One still here repeats this all the time.
      clearTimeout(left.current);
      left.current = setTimeout(() => setOver(false), 200);
    }
    function drop(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      clearTimeout(left.current);
      setOver(false);
      // Another dialog is in the way.
      if (!dialog.open && document.querySelector("dialog[open]")) return;
      take(event.dataTransfer?.files ?? null, dialog.open ? again : undefined);
    }
    window.addEventListener("dragover", dragOver);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", dragOver);
      window.removeEventListener("drop", drop);
    };
  });

  return { dialog, busy, problem, again, over, open, take };
}

type Import = ReturnType<typeof useImport>;

export function DropArea({ busy, over, take }: Pick<Import, "busy" | "over" | "take">) {
  return (
    <label
      className={cn(
        "relative grid min-h-40 cursor-pointer place-content-center justify-items-center gap-1 rounded-card border border-dashed border-muted px-4 py-8 text-center transition-colors duration-200 hover:bg-text/4",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-text",
        over && "bg-accent",
        busy && "pointer-events-none",
      )}
    >
      {busy ? (
        <span aria-hidden="true" className="size-[18px] animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        <FileUp {...icon} />
      )}
      <span>{busy ? "Checking the PDF" : "Drop a PDF here, or choose one"}</span>
      <small className="text-sm text-muted">Up to 50 MB</small>
      <input
        type="file"
        accept="application/pdf,.pdf"
        disabled={busy}
        className="sr-only"
        onChange={(event) => {
          take(event.target.files);
          // So the same file can be chosen again after a problem.
          event.target.value = "";
        }}
      />
    </label>
  );
}

export function ImportDialog({ dialog, busy, problem, again, over, take, subject }: Import & { subject: string }) {
  const titleId = useId();
  return (
    <>
      <Dialog open={dialog.open} titleId={titleId} busy={busy} onClose={dialog.hide}>
        <div className="grid gap-4">
          <h2 id={titleId} className="text-[22px] leading-snug font-semibold wrap-anywhere">
            {again ? `Import ${again.title} again` : "Import a PDF"}
          </h2>
          <DropArea busy={busy} over={over} take={take} />
          {problem && (
            <p role="alert" className="text-danger">
              {problem}
            </p>
          )}
          <div className="flex justify-end">
            <Button variant="plain" onClick={dialog.hide} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>
      {over && !dialog.open && (
        <div className="pointer-events-none fixed inset-3 z-40 grid animate-arrive place-items-center rounded-pane border-2 border-dashed border-text bg-surface/90 p-4 text-center">
          <p className="text-[22px] font-semibold wrap-anywhere">Drop to import into {subject}</p>
        </div>
      )}
    </>
  );
}
