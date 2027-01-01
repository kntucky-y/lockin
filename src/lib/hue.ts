import type { CSSProperties } from "react";
import type { SubjectColor } from "@/lib/types";

/** The middle of the widest gap around the circle, so a new subject looks unlike the others. */
export function freshHue(used: number[]): number {
  if (used.length === 0) return 247;
  const hues = [...new Set(used)].sort((a, b) => a - b);
  let widest = 0;
  let middle = 0;
  hues.forEach((hue, index) => {
    // A lone hue is a full turn from itself.
    const gap = (hues[(index + 1) % hues.length]! - hue + 360) % 360 || 360;
    if (gap > widest) {
      widest = gap;
      middle = Math.round(hue + gap / 2) % 360;
    }
  });
  return middle;
}

const bands: [under: number, name: string][] = [
  [20, "pink"],
  [50, "coral"],
  [80, "orange"],
  [110, "yellow"],
  [160, "green"],
  [210, "teal"],
  [265, "blue"],
  [320, "purple"],
];

export function colorName({ hue, strength }: SubjectColor): string {
  if (strength < 10) return "Grey";
  const name = bands.find(([under]) => hue < under)?.[1] ?? "pink";
  return strength < 45 ? `Pale ${name}` : name[0]!.toUpperCase() + name.slice(1);
}

// globals.css mixes these two into the theme's own lightness.
export const tint = ({ hue, strength }: SubjectColor) => ({ "--hue": hue, "--strength": strength }) as CSSProperties;
