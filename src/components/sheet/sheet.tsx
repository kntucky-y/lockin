"use client";

import { Printer } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { noteColor } from "@/components/study/colors";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { block } from "@/components/ui/waiting";
import { applyPending } from "@/lib/apply-pending";
import { drawBoxes, type Boxed } from "@/lib/box-picture";
import { cn } from "@/lib/cn";
import { loadPdf } from "@/lib/pdf-files";
import { sheetPages } from "@/lib/sheet";
import type { Note, StudyData } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";

type Pictures = ReadonlyMap<string, string | null>;

/** A picture of each boxed part, or null for one that can't be made. Those still being drawn aren't in it. */
function usePictures(owner: string, documentId: string, notes: Note[]): { pictures: Pictures; ready: boolean } {
  const boxes = notes.flatMap(({ id, page, rects, boxed }): Boxed[] => (boxed && page && rects?.[0] ? [{ id, page, rect: rects[0] }] : []));
  // As text, so newer data with the same boxes doesn't draw them again.
  const wanted = JSON.stringify(boxes);
  const [pictures, setPictures] = useState<Pictures>(new Map());
  useEffect(() => {
    const boxes = JSON.parse(wanted) as Boxed[];
    if (!boxes.length) return;
    let live = true;
    const urls: string[] = [];
    void drawBoxes(loadPdf(documentId, owner, () => {}), boxes, async (id, picture) => {
      if (!live) return;
      const image = new Image();
      if (picture) {
        urls.push((image.src = URL.createObjectURL(picture)));
        await image.decode().catch(() => {});
      }
      if (live) setPictures((pictures) => new Map(pictures).set(id, image.naturalWidth ? image.src : null));
    });
    return () => {
      live = false;
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [owner, documentId, wanted]);
  return { pictures, ready: boxes.every(({ id }) => pictures.has(id)) };
}

/** Everything written about a document, on paper: terms on the left and what they mean on the right, so one side can be covered. */
export function StudySheet({ owner, data }: { owner: string; data: StudyData }) {
  const { outbox } = useAutosave();
  // What is still being saved is newer than what the server sent.
  const study = useMemo(() => applyPending(data, outbox?.pending(data.doc.id) ?? []), [data, outbox]);
  const pages = sheetPages(study);
  const keywords = study.notes.filter((note) => note.page === null);
  const { pictures, ready } = usePictures(owner, study.doc.id, study.notes);
  const empty = !pages.length && !keywords.length;

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-semibold tracking-tight wrap-anywhere">{study.doc.title}</h1>
          <p className="mt-1 text-muted">{study.subject.name}</p>
        </div>
        {!empty && (
          <Button busy={!ready} onClick={() => window.print()} className="print:hidden">
            <Printer {...icon} />
            Print or save as PDF
          </Button>
        )}
      </div>
      {empty && (
        <div className="animate-row">
          <p className="font-medium">Nothing to print yet.</p>
          <p className="mt-1 text-muted">{study.doc.isPdf ? "Highlight or box something, or write what a page says, and it shows up here." : "Type a keyword in your notes, and it shows up here."}</p>
        </div>
      )}
      <div className="grid gap-8">
        {pages.map(({ page, summary, notes }) => (
          <Part key={page} name={`Page ${page}`}>
            {summary && <p className="mb-3 max-w-[70ch] whitespace-pre-wrap wrap-anywhere">{summary}</p>}
            <Notes notes={notes} pictures={pictures} />
          </Part>
        ))}
        {keywords.length > 0 && (
          <Part name="Class keywords">
            <Notes notes={keywords} pictures={pictures} />
          </Part>
        )}
      </div>
    </>
  );
}

function Part({ name, children }: { name: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="animate-row">
      <h2 id={id} className="mb-2 break-after-avoid border-b border-border pb-2 text-[17px] font-semibold">
        {name}
      </h2>
      {children}
    </section>
  );
}

function Notes({ notes, pictures }: { notes: Note[]; pictures: Pictures }) {
  if (!notes.length) return null;
  return (
    <ul>
      {notes.map((note) => (
        <li key={note.id} className="grid break-inside-avoid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <h3 className="pt-2.5 sm:pr-6 sm:pb-2.5">
            {/* Browsers leave colours off paper unless told, and these say which highlight it is. */}
            <span className={cn("box-decoration-clone rounded-[6px] px-2 py-0.5 font-medium wrap-anywhere [print-color-adjust:exact]", noteColor[note.color])}>{note.term}</span>
          </h3>
          <div className="border-border pt-1.5 pb-2.5 sm:border-l sm:pt-2.5 sm:pl-6">
            {note.boxed && <Picture note={note} url={pictures.get(note.id)} />}
            {note.meaning.trim() ? (
              <p className="whitespace-pre-wrap wrap-anywhere">{note.meaning}</p>
            ) : (
              <p className="h-8 border-b border-muted">
                <span className="sr-only">Not explained yet</span>
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Picture({ note, url }: { note: Note; url: string | null | undefined }) {
  if (url === null) return null;
  // About as wide as it is on its page, but never too small to read.
  const width = `max(min(100%, 260px), ${(note.rects?.[0]?.w ?? 1) * 100}%)`;
  if (!url) return <div aria-hidden="true" className={`${block} mb-2 h-32`} style={{ width }} />;
  // eslint-disable-next-line @next/next/no-img-element -- made in this browser, so there is nothing for next/image to fetch
  return <img src={url} alt={note.term} className="mb-2 animate-arrive rounded-[4px] border border-border" style={{ width }} />;
}
