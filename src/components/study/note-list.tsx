"use client";

import { Check, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, ViewTransition, type KeyboardEvent, type RefObject } from "react";
import { colors, noteColor } from "@/components/study/colors";
import type { Shown } from "@/components/study/highlight-layer";
import { TYPING_MS } from "@/components/study/keyword-list";
import { ShowMeaning } from "@/components/study/show-meaning";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { MAX_MEANING, MAX_TERM } from "@/lib/limits";
import type { NoteInput } from "@/lib/schemas";
import type { Note } from "@/lib/types";
import { useSlide } from "@/lib/use-slide";

type NoteListProps = {
  /** Highlights, in page order. */
  notes: Note[];
  shown: Shown;
  onSave: (note: NoteInput, delayMs?: number) => void;
  onDelete: (note: Note) => void;
  /** Whether its meaning waits behind a button. */
  covered: (note: Note) => boolean;
  onUncover: (id: string) => void;
  /** Goes to its highlight. */
  onGo: (note: Note) => void;
  /** Takes focus when the button that had it goes. */
  heading: RefObject<HTMLHeadingElement | null>;
};

const tool = "grid size-11 place-items-center rounded-control transition duration-200 ease-soft hover:bg-text/7 active:scale-95 min-[900px]:size-8";

export function NoteList({ notes, shown, onSave, onDelete, covered, onUncover, onGo, heading }: NoteListProps) {
  const [opened] = useState(() => new Set(notes.map((note) => note.id)));
  const [editing, setEditing] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useSlide(list);

  useEffect(() => {
    if (shown) document.getElementById(`note-${shown.id}`)?.scrollIntoView({ block: "nearest" });
  }, [shown]);

  return (
    <ul ref={list} aria-label="Highlights" className="-mx-3">
      {notes.map((note, index) => (
        <ViewTransition key={note.id} exit="fade-out" default="none">
          <li
            id={`note-${note.id}`}
            data-shown={shown?.id === note.id}
            className="group animate-row scroll-my-4 rounded-control px-3 py-3 transition-colors duration-200 data-[shown=true]:bg-sunk"
            // Only the opening staggers: a long list, or a note added later, shouldn't wait.
            style={{ animationDelay: `${opened.has(note.id) ? Math.min(index, 8) * 60 : 0}ms` }}
          >
            {editing === note.id ? (
              <TermField
                term={note.term}
                onDone={(term) => {
                  setEditing(null);
                  if (term && term !== note.term) onSave({ ...note, term });
                }}
              />
            ) : (
              <button
                type="button"
                aria-label={`${note.term}, page ${note.page}`}
                title="Show it in the PDF"
                onClick={() => onGo(note)}
                className={cn("min-h-9 rounded-[6px] px-2 py-1 text-left font-medium transition duration-200 ease-soft hover:-translate-y-px min-[900px]:min-h-7 min-[900px]:py-0.5", noteColor[note.color])}
              >
                <span className="line-clamp-4 wrap-anywhere">{note.term}</span>
              </button>
            )}
            {covered(note) ? (
              <ShowMeaning term={note.term} onPress={() => onUncover(note.id)} className="mt-1 px-2" />
            ) : (
              <textarea
                data-meaning=""
                rows={1}
                aria-label={`Meaning of ${note.term}`}
                placeholder="Write what you understood"
                maxLength={MAX_MEANING}
                value={note.meaning}
                onChange={(event) => onSave({ ...note, meaning: event.target.value }, TYPING_MS)}
                className="mt-1 block field-sizing-content min-h-11 w-full resize-none rounded-control px-2 pt-2 pb-2 text-[1rem] transition-colors duration-200 placeholder:text-muted hover:bg-text/4 focus:bg-text/4 min-[900px]:min-h-9 min-[900px]:py-1.5 min-[900px]:text-base"
              />
            )}
            <div className="flex min-h-11 items-center pl-2 min-[900px]:min-h-8">
              <span className="mr-auto text-sm text-muted tabular-nums">Page {note.page}</span>
              {/* Their place is always kept, so the note never moves as they appear. */}
              <div
                // A press would take focus from the meaning, and on a phone hide these before the click.
                onPointerDown={(event) => event.preventDefault()}
                onMouseDown={(event) => event.preventDefault()}
                className="flex transition duration-200 ease-soft group-focus-within:visible group-focus-within:opacity-100 max-[899px]:invisible min-[900px]:opacity-0 min-[900px]:group-hover:opacity-100"
              >
                {colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Make ${note.term} ${color}`}
                    aria-pressed={note.color === color}
                    onClick={() => onSave({ ...note, color })}
                    className={tool}
                  >
                    <span className={cn("grid size-5 place-items-center rounded-full border border-muted", noteColor[color])}>
                      {note.color === color && <Check {...icon} size={12} />}
                    </span>
                  </button>
                ))}
                <button type="button" aria-label={`Edit ${note.term}`} onClick={() => setEditing(note.id)} className={cn(tool, "text-muted hover:text-text")}>
                  <Pencil {...icon} size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${note.term}`}
                  onClick={() => {
                    heading.current?.focus({ preventScroll: true });
                    onDelete(note);
                  }}
                  className={cn(tool, "text-muted hover:text-danger")}
                >
                  <Trash2 {...icon} size={16} />
                </button>
              </div>
            </div>
          </li>
        </ViewTransition>
      ))}
    </ul>
  );
}

function TermField({ term, onDone }: { term: string; onDone: (term: string) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.select(), []);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Not the Enter that picks a word in a Japanese or Chinese keyboard.
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    // Esc here only leaves the field as it was.
    event.stopPropagation();
    if (event.key === "Escape") event.currentTarget.value = term;
    const note = event.currentTarget.closest("li");
    event.currentTarget.blur();
    // Its meaning, since this field is about to go.
    note?.querySelector<HTMLElement>("[data-meaning]")?.focus();
  }

  return (
    <textarea
      ref={field}
      rows={1}
      aria-label="Highlighted text"
      defaultValue={term}
      maxLength={MAX_TERM}
      onKeyDown={onKeyDown}
      onBlur={(event) => onDone(event.target.value.replace(/\s+/g, " ").trim())}
      className="block field-sizing-content min-h-11 w-full resize-none rounded-control border border-muted bg-surface px-2 pt-2 pb-2 text-[1rem] font-medium min-[900px]:min-h-9 min-[900px]:py-1.5 min-[900px]:text-base"
    />
  );
}
