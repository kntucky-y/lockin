"use client";

import { PenLine } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { colors, markColor } from "@/components/study/colors";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import type { PageSelection } from "@/lib/selection";
import type { Color } from "@/lib/types";

const EDGE = 12;

type SelectionBarProps = {
  selection: PageSelection;
  /** The one Explain uses. */
  color: Color;
  onHighlight: (color: Color) => void;
  onExplain: () => void;
  onClose: () => void;
};

/** Sits under what is selected, or over it where there is no room, and always inside the reader. */
export function SelectionBar({ selection, color, onHighlight, onExplain, onClose }: SelectionBarProps) {
  const bar = useRef<HTMLDivElement>(null);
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
    </div>
  );
}
