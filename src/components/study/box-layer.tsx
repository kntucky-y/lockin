import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { boxFrom, nudge, type Point } from "@/lib/anchor";
import type { Rect } from "@/lib/types";

const MIDDLE: Rect = { x: 0.3, y: 0.375, w: 0.4, h: 0.25 };
const share = (value: number) => `${value * 100}%`;
const place = ({ x, y, w, h }: Rect) => ({ left: share(x), top: share(y), width: share(w), height: share(h) });
const line = "absolute rounded-[3px] border-2 border-mark-line bg-mark-line/10";

type BoxLayerProps = { page: number; /** Placed with the arrow keys instead of a drag. */ keys: boolean; onBox: (page: number, rect: Rect) => void };

/** Over one page, while a part of it is being boxed. */
export function BoxLayer({ page, keys, onBox }: BoxLayerProps) {
  return keys ? <KeyBox page={page} onBox={onBox} /> : <DragBox page={page} onBox={onBox} />;
}

function DragBox({ page, onBox }: Omit<BoxLayerProps, "keys">) {
  const from = useRef<Point | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const read = (event: PointerEvent) => from.current && boxFrom(from.current, { x: event.clientX, y: event.clientY }, event.currentTarget.getBoundingClientRect());
  function stop() {
    from.current = null;
    setRect(null);
  }
  return (
    <div
      className="absolute inset-0 z-3 cursor-crosshair touch-none select-none"
      onPointerDown={(event) => {
        // A second finger doesn't start another.
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        from.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={(event) => event.isPrimary && from.current && setRect(read(event))}
      onPointerUp={(event) => {
        if (!event.isPrimary) return;
        const drawn = read(event);
        stop();
        if (drawn) onBox(page, drawn);
      }}
      onPointerCancel={stop}
      onClick={(event) => event.stopPropagation()}
    >
      {rect && <div className={line} style={place(rect)} />}
    </div>
  );
}

function KeyBox({ page, onBox }: Omit<BoxLayerProps, "keys">) {
  const [rect, setRect] = useState(MIDDLE);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  // Returns nothing: some browsers answer with a promise, which React would take for a clean-up.
  useEffect(() => void box.current?.scrollIntoView({ block: "nearest", inline: "nearest" }), [rect]);

  function onKeyDown(event: KeyboardEvent) {
    if (!event.key.startsWith("Arrow") && event.key !== "Enter") return;
    // Arrows would scroll the page, and Enter would start the meaning with an empty line.
    event.preventDefault();
    if (event.key === "Enter") onBox(page, rect);
    else setRect(nudge(rect, event.key, event.shiftKey));
  }
  return (
    <div
      ref={box}
      role="application"
      tabIndex={0}
      aria-label={`Box on page ${page}. Arrows move it, Shift and arrows resize it, Enter saves it, Escape cancels.`}
      onKeyDown={onKeyDown}
      onClick={(event) => event.stopPropagation()}
      className={`${line} z-3 scroll-m-4`}
      style={place(rect)}
    />
  );
}
