"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState, ViewTransition, type FormEvent, type RefObject } from "react";
import type { Shown } from "@/components/study/highlight-layer";
import { ShowMeaning } from "@/components/study/show-meaning";
import { TextField } from "@/components/ui/field";
import { icon } from "@/components/ui/icon";
import { MAX_MEANING, MAX_TERM } from "@/lib/limits";
import type { NoteInput } from "@/lib/schemas";
import type { Note } from "@/lib/types";
import { useSlide } from "@/lib/use-slide";

export const TYPING_MS = 600;

type KeywordListProps = {
  documentId: string;
  notes: Note[];
  shown: Shown;
  onSave: (note: NoteInput, delayMs?: number) => void;
  onDelete: (note: Note) => void;
  /** Whether its meaning waits behind a button. */
  covered: (note: Note) => boolean;
  onUncover: (id: string) => void;
  /** Whether typing keywords is what the screen opens for. */
  autoFocus: boolean;
  /** Takes focus when the button that had it goes. */
  heading: RefObject<HTMLHeadingElement | null>;
};

export function KeywordList({ documentId, notes, shown, onSave, onDelete, covered, onUncover, autoFocus, heading }: KeywordListProps) {
  const [opened] = useState(() => new Set(notes.map((note) => note.id)));
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useSlide(list);

  // The field moves down with each new row, so it is kept on screen while it is in use.
  useEffect(() => {
    if (document.activeElement === input.current) input.current?.scrollIntoView({ block: "nearest" });
  }, [notes.length]);

  function add(event: FormEvent) {
    event.preventDefault();
    const field = input.current!;
    const term = field.value.trim();
    if (!term) return;
    onSave({ id: crypto.randomUUID(), documentId, term, meaning: "", color: "yellow", page: null, rects: null, boxed: false, createdAt: new Date().toISOString() });
    field.value = "";
  }

  const toExplain = notes.filter((note) => !note.meaning.trim()).length;

  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 ref={heading} tabIndex={-1} className="text-[17px] font-semibold outline-none">
          Class keywords
        </h2>
        {toExplain > 0 && <p className="text-sm text-muted">{toExplain} to explain</p>}
      </div>
      {notes.length === 0 && <p className="mt-2 text-muted">Type keywords as you listen. You can explain them later.</p>}
      <ul ref={list} aria-label="Class keywords" className="mt-2">
        {notes.map((note, index) => (
          <ViewTransition key={note.id} exit="fade-out" default="none">
            {/* On a phone the meaning takes the second line, under the keyword and its button. */}
            <li
              id={`note-${note.id}`}
              data-shown={shown?.id === note.id}
              className="group grid animate-row grid-cols-[minmax(0,1fr)_auto] items-start border-b border-border pb-2 transition-colors duration-200 data-[shown=true]:bg-sunk min-[900px]:grid-cols-[180px_minmax(0,1fr)_auto] min-[900px]:gap-2 min-[900px]:py-1"
              // Only the opening staggers: a long list, or a row added later, shouldn't wait.
              style={{ animationDelay: `${opened.has(note.id) ? Math.min(index, 8) * 60 : 0}ms` }}
            >
              <span className="py-2.5 font-medium wrap-anywhere min-[900px]:py-1.5">{note.term}</span>
              {covered(note) ? (
                <ShowMeaning term={note.term} onPress={() => onUncover(note.id)} className="px-3 max-[899px]:col-span-full max-[899px]:row-start-2" />
              ) : (
                // shortcut: grows by CSS field-sizing. A browser without it scrolls inside one line.
                <textarea
                  data-meaning=""
                  rows={1}
                  aria-label={`Meaning of ${note.term}`}
                  placeholder="Explain it later"
                  maxLength={MAX_MEANING}
                  value={note.meaning}
                  onChange={(event) => onSave({ ...note, meaning: event.target.value }, TYPING_MS)}
                  className="field-sizing-content min-h-11 resize-none rounded-control px-3 pt-1.5 pb-2.5 text-[1rem] transition-colors duration-200 placeholder:text-muted hover:bg-sunk focus:bg-sunk max-[899px]:col-span-full max-[899px]:row-start-2 max-[899px]:-mx-3 min-[900px]:min-h-9 min-[900px]:py-1.5 min-[900px]:text-base"
                />
              )}
              {/* Its place is always kept, so the row never moves as it appears. */}
              <button
                type="button"
                aria-label={`Delete ${note.term}`}
                // The press would take focus from the meaning, and on a phone hide this before the click.
                onPointerDown={(event) => event.preventDefault()}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  heading.current?.focus({ preventScroll: true });
                  onDelete(note);
                }}
                className="grid size-11 place-items-center rounded-control text-muted transition duration-200 ease-soft group-focus-within:visible group-focus-within:opacity-100 hover:bg-text/7 hover:text-danger active:scale-95 max-[899px]:invisible max-[899px]:col-start-2 max-[899px]:row-start-1 min-[900px]:size-9 min-[900px]:opacity-0 min-[900px]:group-hover:opacity-100"
              >
                <Trash2 {...icon} />
              </button>
            </li>
          </ViewTransition>
        ))}
      </ul>
      <form onSubmit={add} className="mt-4">
        {/* The margin leaves room for the message a delete shows. */}
        <TextField ref={input} data-tour="keyword" label="New keyword" placeholder="Type a keyword, press Enter" maxLength={MAX_TERM} autoComplete="off" autoFocus={autoFocus} className="scroll-mb-24" />
      </form>
    </section>
  );
}
