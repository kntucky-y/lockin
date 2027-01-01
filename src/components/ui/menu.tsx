"use client";

import { Ellipsis } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { icon } from "@/components/ui/icon";

type MenuProps = { label: string; items: { id: string; label: string; icon: ReactNode; onSelect: () => void }[] };

// A popover gives the top layer, Escape and closing on an outside click. The keys are the menu pattern's.
// shortcut: placed by CSS anchor positioning, which Safari has from 26. Older ones keep the centred popover.
export function Menu({ label, items }: MenuProps) {
  const id = useId();
  const anchor = `--menu-${id.replace(/\W/g, "")}`;
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const startAtEnd = useRef(false);
  const [open, setOpen] = useState(false);

  const options = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  const close = () => {
    menu.current?.hidePopover();
    button.current?.focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        style={{ anchorName: anchor }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          startAtEnd.current = event.key === "ArrowUp";
          if (open) options().at(startAtEnd.current ? -1 : 0)?.focus();
          else button.current?.click();
        }}
        className="grid size-11 shrink-0 place-items-center rounded-control text-muted transition duration-200 ease-soft hover:bg-text/7 hover:text-text active:scale-95 aria-expanded:bg-text/7 aria-expanded:text-text min-[900px]:size-9"
      >
        <Ellipsis {...icon} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        style={{ positionAnchor: anchor }}
        // Still on screen while it fades, but already gone for the keyboard and screen readers.
        onBeforeToggle={(event) => {
          const closing = event.newState !== "open";
          event.currentTarget.inert = closing;
          // For tools that read the page without honouring inert.
          event.currentTarget.ariaHidden = String(closing);
        }}
        onToggle={(event) => {
          const opened = event.newState === "open";
          setOpen(opened);
          if (opened) options().at(startAtEnd.current ? -1 : 0)?.focus();
          startAtEnd.current = false;
        }}
        onKeyDown={(event) => {
          const all = options();
          const at = all.indexOf(document.activeElement as HTMLElement);
          const next = { ArrowDown: (at + 1) % all.length, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
          if (next !== undefined) {
            event.preventDefault();
            all.at(next)?.focus();
          } else if (event.key === "Escape") {
            // Safari doesn't focus a clicked button, so the browser may not know to return there.
            event.preventDefault();
            close();
          } else if (event.key === "Tab") close();
        }}
        className="not-open:pointer-events-none translate-y-1 opacity-0 transition-[opacity,translate,display,overlay] transition-discrete duration-150 ease-soft open:translate-y-0 open:opacity-100 open:duration-200 starting:open:translate-y-1 starting:open:opacity-0 m-auto max-h-[60dvh] max-w-[min(280px,calc(100vw-32px))] min-w-44 overflow-y-auto rounded-card border border-border bg-surface p-1 text-text shadow-lift [position-area:bottom_span-left] [position-try-fallbacks:flip-block] supports-[position-area:bottom]:inset-auto supports-[position-area:bottom]:m-0"
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              close();
              item.onSelect();
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-control px-3 py-1.5 text-left hover:bg-text/7 focus-visible:bg-text/7 min-[900px]:min-h-9"
          >
            <span className="shrink-0 text-muted">{item.icon}</span>
            <span className="min-w-0 wrap-anywhere">{item.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
