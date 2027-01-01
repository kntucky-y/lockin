import type { CSSProperties } from "react";
import type { SubjectColor } from "@/lib/types";

// globals.css mixes these two into the theme's own lightness.
const tint = ({ hue, strength }: SubjectColor) => ({ "--hue": hue, "--strength": strength }) as CSSProperties;

export function SubjectDot({ color }: { color: SubjectColor }) {
  return <span aria-hidden="true" style={tint(color)} className="subject-tint size-3 shrink-0 rounded-sm ring-1 ring-text/30 ring-inset" />;
}
