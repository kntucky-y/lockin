import type { CSSProperties } from "react";

// A number that counts up once as it appears. The real one stays in the page the whole time:
// it holds the width, it is what screen readers get, and it is what shows if nothing animates.
export function Count({ value }: { value: number }) {
  if (value === 0) return value;
  const steps = Math.min(value, 12);
  const strip = Array.from({ length: steps + 1 }, (_, step) => Math.round((value * step) / steps));
  return (
    <span className="count">
      <span className="count-real">{value}</span>
      <span aria-hidden="true" className="count-strip" data-strip={strip.join("\n")} style={{ "--steps": steps } as CSSProperties} />
    </span>
  );
}
