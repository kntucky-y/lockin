import { cn } from "@/lib/cn";
import type { Bar } from "@/lib/strip";

/** One bar for each page, filled by how far it has got. Only a picture: whatever holds it says the same in words. */
export function StripBars({ bars, className }: { bars: Bar[]; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex gap-[3px]", className)}>
      {bars.map((bar) => (
        <span key={bar.from} className="flex-1 overflow-hidden rounded-[5px] bg-sunk inset-ring inset-ring-muted/45">
          <span className="block h-full origin-bottom bg-fill transition-transform duration-500 ease-soft" style={{ transform: `scaleY(${bar.fill})` }} />
        </span>
      ))}
    </span>
  );
}
