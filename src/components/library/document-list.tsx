"use client";

import Link from "next/link";
import { useState } from "react";
import { createClassNote } from "@/actions/documents";
import { useSave } from "@/components/library/use-save";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { classNoteTitle } from "@/lib/dates";
import type { listDocuments } from "@/lib/queries";

type Row = Awaited<ReturnType<typeof listDocuments>>[number];

function summary({ isPdf, pageCount, marks, noteCount, toExplain }: Row): string {
  const what = isPdf
    ? `PDF, ${marks.filter((mark) => mark.state === "got_it").length} of ${pageCount} pages`
    : `${noteCount} ${noteCount === 1 ? "keyword" : "keywords"}`;
  return toExplain ? `${what}, ${toExplain} to explain` : what;
}

export function DocumentList({ subjectId, documents }: { subjectId: string; documents: Row[] }) {
  const { busy, save } = useSave();
  const [toast, setToast] = useState({ message: null as string | null, key: 0 });
  const say = (message: string | undefined) => setToast(({ key }) => ({ message: message ?? null, key: key + 1 }));

  return (
    <>
      <div className="mt-3 mb-4 flex animate-rise gap-2 [animation-delay:80ms] min-[900px]:mb-8">
        <Button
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
                <strong className="text-base font-medium break-words">{document.title}</strong>
                <small className="text-sm text-muted">{summary(document)}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Toast key={toast.key} message={toast.message} onClose={() => say(undefined)} />
    </>
  );
}
