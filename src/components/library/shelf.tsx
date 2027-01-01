"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { SubjectGlyph } from "@/components/library/subject-icon";
import { countdown } from "@/lib/dates";
import { tint } from "@/lib/hue";
import { nearest, pose, thrown } from "@/lib/shelf";
import type { Subject } from "@/lib/types";
import { useToday } from "@/lib/use-today";

// Safari got scrollend late.
const SETTLE_MS = 120;
// A press that moves less than this is a click.
const SLIP = 5;

const isStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function stand(distance: number, slot: number, still = false): { transform: string; zIndex: number } {
  const { x, turn, scale, layer } = pose(distance, slot);
  return { transform: still ? `scale(${scale})` : `translateX(${x}px) perspective(800px) rotateY(${turn}deg) scale(${scale})`, zIndex: layer };
}

const slotOf = (element: HTMLElement) => (element.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;

function arrange(element: HTMLElement) {
  const slot = slotOf(element);
  const still = isStill();
  [...element.children].forEach((child, at) => {
    const { transform, zIndex } = stand(at - element.scrollLeft / slot, slot, still);
    (child as HTMLElement).style.zIndex = String(zIndex);
    (child.firstElementChild as HTMLElement).style.transform = transform;
  });
}

type ShelfProps = { subjects: Subject[]; selected: string; /** How many pages to look at again, by subject. */ again: ReadonlyMap<string, number>; onChoose: (id: string) => void };

/** Every subject as a notebook. The browser does the scrolling, and the one in the middle is the chosen one. */
export function Shelf({ subjects, selected, again, onChoose }: ShelfProps) {
  const today = useToday();
  const index = subjects.findIndex((subject) => subject.id === selected);
  // Only for the first paint. From then on the scrolling decides how they stand.
  const [first] = useState(index);
  const rail = useRef<HTMLDivElement>(null);
  // Where it is going, which is ahead of the chosen one while it glides.
  const target = useRef(index);
  const started = useRef(false);
  const drag = useRef<{ x: number; from: number; last: number; at: number; speed: number } | null>(null);
  const dragged = useRef(false);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);

  function settle() {
    const element = rail.current;
    if (!element || drag.current) return;
    element.removeAttribute("data-dragging");
    target.current = nearest(element.scrollLeft, slotOf(element), subjects.length);
    const { id } = subjects[target.current]!;
    if (id !== selected) onChoose(id);
  }

  function go(to: number, smooth = true) {
    const element = rail.current!;
    target.current = Math.max(0, Math.min(subjects.length - 1, to));
    const left = target.current * slotOf(element);
    // Already there, so no scrolling will say that it has ended.
    if (Math.abs(element.scrollLeft - left) < 1) return settle();
    element.scrollTo({ left, behavior: smooth && !isStill() ? "smooth" : "instant" });
  }

  // Chosen from somewhere else: the address, a new subject, or a neighbour of a deleted one.
  useLayoutEffect(() => {
    const element = rail.current!;
    if (nearest(element.scrollLeft, slotOf(element), subjects.length) !== index) go(index, started.current);
    else target.current = index;
    started.current = true;
    arrange(element);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only these move it. The functions are new each time.
  }, [index, subjects.length]);

  // The notebooks are narrower on a phone, so the same one is elsewhere after turning it.
  useEffect(() => {
    const element = rail.current!;
    let slot = slotOf(element);
    const observer = new ResizeObserver(() => {
      if (slotOf(element) === slot) return;
      slot = slotOf(element);
      element.scrollTo({ left: target.current * slot, behavior: "instant" });
      arrange(element);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(settling.current);
    };
  }, []);

  function onScroll() {
    arrange(rail.current!);
    if ("onscrollend" in window) return;
    clearTimeout(settling.current);
    settling.current = setTimeout(settle, SETTLE_MS);
  }

  // Touch scrolls by itself. A mouse needs help.
  function onPointerDown(event: PointerEvent) {
    dragged.current = false;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const element = rail.current!;
    drag.current = { x: event.clientX, from: element.scrollLeft, last: event.clientX, at: event.timeStamp, speed: 0 };
    const over = new AbortController();
    const end = () => {
      over.abort();
      const { speed } = drag.current!;
      drag.current = null;
      if (dragged.current) go(thrown(element.scrollLeft, speed, slotOf(element), subjects.length));
    };
    window.addEventListener(
      "pointermove",
      (move) => {
        const now = drag.current!;
        if (!dragged.current && Math.abs(move.clientX - now.x) < SLIP) return;
        dragged.current = true;
        element.setAttribute("data-dragging", "");
        now.speed = (move.clientX - now.last) / Math.max(1, move.timeStamp - now.at);
        now.last = move.clientX;
        now.at = move.timeStamp;
        element.scrollLeft = now.from - (move.clientX - now.x);
      },
      over,
    );
    window.addEventListener("pointerup", end, over);
    window.addEventListener("pointercancel", end, over);
  }

  function onClick(event: MouseEvent, at: number) {
    // Those open it in another tab.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // The end of a drag is no click. Enter has no detail, and never was one.
    if (!dragged.current || !event.detail) go(at);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const from = Number((event.target as HTMLElement).dataset.index);
    const to = ({ ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: subjects.length - 1 } as Partial<Record<string, number>>)[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const at = Math.max(0, Math.min(subjects.length - 1, to));
    rail.current!.querySelector<HTMLElement>(`[data-index="${at}"]`)?.focus({ preventScroll: true });
    go(at);
  }

  return (
    <nav aria-label="Subjects" className="relative max-[899px]:-mx-4">
      <Step label="Previous subject" className="left-0" disabled={index === 0} onClick={() => go(target.current - 1)}>
        <ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" />
      </Step>
      <div
        ref={rail}
        className="shelf"
        onScroll={onScroll}
        onScrollEnd={settle}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onDragStart={(event) => event.preventDefault()}
      >
        {subjects.map((subject, at) => {
          const { transform, zIndex } = stand(at - first, 156);
          return (
            <span key={subject.id} className="shelf-slot" data-chosen={at === index} style={{ zIndex }}>
              <a
                href={`/?s=${subject.id}`}
                data-index={at}
                aria-current={at === index ? "page" : undefined}
                tabIndex={at === index ? 0 : -1}
                onClick={(event) => onClick(event, at)}
                className="notebook tinted"
                style={{ ...tint(subject.color), transform }}
              >
                <span aria-hidden="true" className="notebook-tabs">
                  {Array.from({ length: Math.min(3, again.get(subject.id) ?? 0) }, (_, tab) => (
                    <i key={tab} />
                  ))}
                </span>
                <span aria-hidden="true" className="notebook-leaf" />
                <span aria-hidden="true" className="notebook-ribbon" />
                <span className="notebook-cover">
                  <span aria-hidden="true" className="notebook-icon">
                    <SubjectGlyph icon={subject.icon} size={46} />
                  </span>
                  <span className="notebook-label">
                    <span className="line-clamp-2 wrap-anywhere">{subject.name}</span>{" "}
                    {/* Only the browser knows what day it is here. */}
                    <small className="block min-h-[1lh] text-xs font-normal text-muted">{(today || !subject.examOn) && countdown(subject.examOn, today ?? "")}</small>
                  </span>
                </span>
              </a>
            </span>
          );
        })}
      </div>
      <Step label="Next subject" className="right-0" disabled={index === subjects.length - 1} onClick={() => go(target.current + 1)}>
        <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" />
      </Step>
    </nav>
  );
}

// For a mouse. The keyboard has the arrow keys, so these are no Tab stops of their own.
function Step({ label, className, disabled, onClick, children }: { label: string; className: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`absolute bottom-[88px] z-10 hidden size-11 place-items-center rounded-full border border-border bg-surface transition duration-200 ease-soft hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-0 min-[900px]:grid ${className}`}
    >
      {children}
    </button>
  );
}
