"use client";

import { Flame as Outline } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { cn } from "@/lib/cn";

type FlameProps = { lit: boolean; size: number; delay?: number; flicker?: boolean };

// Decoration: the words beside it say what it shows.
// A delay lights it as it appears. Without one, only turning lit on screen does, with a ring.
export function Flame({ lit, size, delay, flicker = false }: FlameProps) {
  const [was, setWas] = useState(lit);
  const [turned, setTurned] = useState(false);
  if (lit !== was) {
    setWas(lit);
    setTurned(lit);
  }
  const style = { "--size": `${size}px`, "--delay": `${delay ?? 0}ms` } as CSSProperties;
  // A little heavier than the other icons, so the small ones keep their contrast.
  const shape = { size: "100%", strokeWidth: 2, "aria-hidden": true } as const;

  return (
    <span aria-hidden="true" style={style} className="flame">
      {lit && turned && <span className="flame-ring" />}
      <Outline {...shape} className="text-muted" />
      {lit && (
        <Outline {...shape} className={cn("flame-fill fill-flame text-flame-edge", (turned || delay !== undefined) && "flame-ignite", flicker && "flame-flicker")}>
          <ellipse cx="12" cy="16.5" rx="2.5" ry="2.75" stroke="none" className="fill-flame-core" />
        </Outline>
      )}
    </span>
  );
}
