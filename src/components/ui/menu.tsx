"use client";

import { useId, useRef, useState } from "react";

type MenuProps = { label: string; items: { id: string; label: string; onSelect: () => void }[] };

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
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="19" cy="12" r="1.6" />
        </svg>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        style={{ positionAnchor: anchor }}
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
        className="m-auto max-h-[60dvh] max-w-[min(280px,calc(100vw-32px))] min-w-44 overflow-y-auto rounded-card border border-border bg-surface p-1 text-text shadow-lift [position-area:bottom_span-left] [position-try-fallbacks:flip-block] supports-[position-area:bottom]:inset-auto supports-[position-area:bottom]:m-0"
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
            className="block min-h-11 w-full rounded-control px-3 py-1.5 text-left wrap-anywhere hover:bg-text/7 focus-visible:bg-text/7 min-[900px]:min-h-9"
          >
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}
