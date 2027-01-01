"use client";

import { PenLine } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { colors, markColor } from "@/components/study/colors";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import type { PageSelection } from "@/lib/selection";
import type { Color } from "@/lib/types";
import { useDefinition } from "@/lib/use-definition";

const EDGE = 12;

type SelectionBarProps = {
  selection: PageSelection;
  /** The one Explain uses. */
  color: Color;
  onHighlight: (color: Color) => void;
  onExplain: () => void;
  /** Saves it with the dictionary's meaning. */
  onUse: (meaning: string) => void;
  onClose: () => void;
};

/** Sits under what is selected, or over it where there is no room, and always inside the reader. */
export function SelectionBar({ selection, color, onHighlight, onExplain, onUse, onClose }: SelectionBarProps) {
  const bar = useRef<HTMLDivElement>(null);
  const definition = useDefinition(selection.word);
  useLayoutEffect(() => {
    const element = bar.current!;
    const { anchor } = selection;
    const reader = element.offsetParent!.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = element;
    const below = anchor.top + anchor.height - reader.top + 10;
    const fits = below + height + EDGE <= reader.height;
    element.style.left = `${Math.max(EDGE, Math.min(anchor.left - reader.left, reader.width - width - EDGE))}px`;
    element.style.top = `${fits ? below : Math.max(EDGE, anchor.top - reader.top - height - 10)}px`;
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      ref={bar}
      role="group"
      aria-label="Selected text"
      // A press would take the selection away before the click.
      onMouseDown={(event) => event.preventDefault()}
      className="absolute z-10 w-max max-w-[min(320px,calc(100%-24px))] animate-arrive rounded-card border border-border bg-surface p-1.5 shadow-lift"
    >
      <div className="flex items-center gap-1">
        {colors.map((each) => (
          <button
            key={each}
            type="button"
            aria-label={`Highlight ${each}`}
            onClick={() => onHighlight(each)}
            className="grid size-11 place-items-center rounded-control transition duration-200 ease-soft hover:bg-text/7 active:scale-95 min-[900px]:size-9"
          >
            <span className={cn("size-5 rounded-full border border-muted", markColor[each], each === color && "outline-2 outline-offset-2 outline-text")} />
          </button>
        ))}
        <Button variant="plain" onClick={onExplain}>
          <PenLine {...icon} />
          Explain
        </Button>
      </div>
      {/* Under the buttons, which are ready before it arrives and must not move when it does. */}
      {definition && (
        <div role="status" className="mt-1.5 w-[280px] max-w-full animate-arrive border-t border-border px-2 pt-2 pb-1">
          <p className="line-clamp-5 wrap-anywhere">{definition.meaning}</p>
          <div className="mt-1 -ml-3 flex flex-wrap items-center justify-between gap-x-2">
            <Button variant="plain" onClick={() => onUse(definition.meaning)} className="font-medium">
              Use this
            </Button>
            <a href={definition.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-4 hover:text-text min-[900px]:min-h-9">
              Wiktionary, CC BY-SA
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
