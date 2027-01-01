"use client";

import { useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { colorName } from "@/lib/hue";
import type { SubjectColor } from "@/lib/types";

// globals.css mixes these two into the theme's own lightness.
const tint = ({ hue, strength }: SubjectColor) => ({ "--hue": hue, "--strength": strength }) as CSSProperties;

export function SubjectDot({ color }: { color: SubjectColor }) {
  return <span aria-hidden="true" style={tint(color)} className="subject-tint size-3 shrink-0 rounded-sm ring-1 ring-text/30 ring-inset" />;
}

// Hue and strength steps.
const arrows: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-5, 0],
  ArrowRight: [5, 0],
  ArrowUp: [0, 5],
  ArrowDown: [0, -5],
};

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

export function ColourPad({ name, defaultColor, error }: { name: string; defaultColor: SubjectColor; error?: string }) {
  const [color, setColor] = useState(defaultColor);
  const labelId = useId();
  const hueInput = useRef<HTMLInputElement>(null);
  const word = colorName(color);

  function pick(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setColor({
      hue: Math.round(clamp((event.clientX - box.left) / box.width, 1) * 359),
      strength: Math.round((1 - clamp((event.clientY - box.top) / box.height, 1)) * 100),
    });
  }

  const ranges = [
    // The degrees too: a name covers many steps, and every weak hue is "Grey".
    { label: "Hue", field: "hue", max: 359, text: `${word}, ${color.hue} degrees` },
    { label: "Strength", field: "strength", max: 100, text: `${color.strength}%` },
  ] as const;

  return (
    <div role="group" aria-labelledby={labelId} className="grid gap-2">
      {/* The margins here and on the pad give the knob room when it sits on an edge. */}
      <div className="mb-2 flex justify-between gap-2">
        <span id={labelId} className="font-medium">
          Colour
        </span>
        <span className="text-muted">{word}</span>
      </div>
      <div
        data-testid="colour-pad"
        className="colour-pad relative mb-2 h-42 touch-none rounded-card select-none [-webkit-touch-callout:none] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-text"
        onPointerDown={(event) => {
          // Control with the main button is a Mac's right click: its menu may swallow the release.
          if (!event.isPrimary || event.button !== 0 || event.ctrlKey) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          // So the arrows can fine-tune a click. Not on touch, where moving focus would shift the sheet mid-drag.
          if (event.pointerType === "mouse") hueInput.current?.focus({ preventScroll: true });
          pick(event);
        }}
        onPointerMove={(event) => {
          // The browser captures every finger by itself, so a second one needs refusing here too.
          if (event.isPrimary && event.buttons && event.currentTarget.hasPointerCapture(event.pointerId)) pick(event);
        }}
        onKeyDown={(event) => {
          const step = arrows[event.key];
          if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          setColor(({ hue, strength }) => ({ hue: clamp(hue + step[0], 359), strength: clamp(strength + step[1], 100) }));
        }}
      >
        {ranges.map(({ label, field, max, text }) => (
          <input
            key={field}
            ref={field === "hue" ? hueInput : undefined}
            type="range"
            name={field}
            min={0}
            max={max}
            value={color[field]}
            onChange={(event) => setColor({ ...color, [field]: event.target.valueAsNumber })}
            aria-label={label}
            aria-valuetext={text}
            className="pointer-events-none absolute inset-0 size-full opacity-0"
          />
        ))}
        {/* Light in both themes, like the pad under it. */}
        <span
          aria-hidden="true"
          style={{ ...tint(color), left: `${(color.hue / 359) * 100}%`, top: `${100 - color.strength}%` }}
          className="light subject-tint colour-knob absolute size-8 -translate-1/2 rounded-full"
        />
      </div>
      <div aria-hidden="true" className="grid grid-cols-2 gap-2">
        {["light", "dark"].map((theme) => (
          <div key={theme} className={cn(theme, "flex min-h-11 min-w-0 items-center gap-2 rounded-control border border-border bg-surface px-3 text-text")}>
            <SubjectDot color={color} />
            <span className="line-clamp-2 min-w-0 py-1 leading-snug wrap-anywhere">{name || "Subject name"}</span>
          </div>
        ))}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
