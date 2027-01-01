import { markColor } from "@/components/study/colors";
import { cn } from "@/lib/cn";
import type { Note } from "@/lib/types";

/** The note being shown. Its key goes up each time it is shown again, so its highlight glows again. */
export type Shown = { id: string; key: number } | null;

const share = (value: number) => `${value * 100}%`;

/** Blended into the page, so the words stay black, and out of the way of selecting them. */
export function HighlightLayer({ notes, shown }: { notes: Note[]; shown: Shown }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-multiply">
      {notes.map((note) =>
        note.rects?.map((rect, index) => (
          <span
            key={`${note.id} ${index}`}
            data-highlight={note.id}
            className={cn("absolute animate-arrive rounded-[3px] transition-colors duration-200", markColor[note.color])}
            style={{ left: share(rect.x), top: share(rect.y), width: share(rect.w), height: share(rect.h) }}
          >
            {shown?.id === note.id && <span key={shown.key} className="absolute -inset-0.5 animate-glow rounded-[5px] ring-3 ring-fill" />}
          </span>
        )),
      )}
    </div>
  );
}
