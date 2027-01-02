import { useState } from "react";
import { markColor } from "@/components/study/colors";
import { cn } from "@/lib/cn";
import type { Note } from "@/lib/types";

/** The note being shown. Its key goes up each time it is shown again, so its highlight glows again. */
export type Shown = { id: string; key: number } | null;

// So a highlight over several lines is drawn down them, as a marker would.
const NEXT_LINE_MS = 80;

const share = (value: number) => `${value * 100}%`;

/** Blended into the page, so the words stay black, and out of the way of selecting them. */
export function HighlightLayer({ notes, shown }: { notes: Pick<Note, "id" | "color" | "rects" | "boxed">[]; shown: Shown }) {
  // Only one made on the page in front of someone sweeps. The rest arrive with their page.
  const [arrived] = useState(() => new Set(notes.map((note) => note.id)));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-multiply">
      {notes.map((note) =>
        note.rects?.map((rect, index) => (
          <span
            key={`${note.id} ${index}`}
            data-highlight={note.id}
            className="absolute"
            style={{ left: share(rect.x), top: share(rect.y), width: share(rect.w), height: share(rect.h) }}
          >
            <span
              className={cn(
                "absolute inset-0 rounded-[3px]",
                // Only an outline, since a fill would cover the figure.
                note.boxed ? "border-2 border-mark-line" : `origin-left transition-colors duration-200 ${markColor[note.color]}`,
                !arrived.has(note.id) && (note.boxed ? "animate-arrive" : "animate-sweep"),
              )}
              style={{ animationDelay: `${index * NEXT_LINE_MS}ms` }}
            />
            {shown?.id === note.id && <span key={shown.key} className="absolute -inset-0.5 animate-glow rounded-[5px] ring-3 ring-fill" />}
          </span>
        )),
      )}
    </div>
  );
}
