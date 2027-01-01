import { cn } from "@/lib/cn";
import type { Bar } from "@/lib/strip";

type StripBarsProps = { bars: Bar[]; /** The page to outline. */ current?: number; /** Whether the bars fill from empty, one after another. */ entering?: boolean; className?: string };

// However many bars there are, the last starts within this long of the first.
const ENTER_MS = 660;

/** One bar for each page, filled by how far it has got. Only a picture: whatever holds it says the same in words. */
export function StripBars({ bars, current = 0, entering = false, className }: StripBarsProps) {
  return (
    <span aria-hidden="true" className={cn("flex gap-[3px]", className)}>
      {bars.map((bar, index) => (
        <span
          key={bar.from}
          data-current={bar.from <= current && current <= bar.to}
          className="flex flex-1 rounded-[5px] data-[current=true]:outline-2 data-[current=true]:outline-text"
        >
          <span className="flex-1 overflow-hidden rounded-[5px] bg-sunk inset-ring inset-ring-muted/45">
            <span
              className={cn("strip-fill block h-full origin-bottom bg-fill transition-transform duration-500 ease-soft", entering && "animate-fill")}
              style={{ transform: `scaleY(${bar.fill})`, ...(entering && { animationDelay: `${240 + index * Math.min(24, ENTER_MS / bars.length)}ms` }) }}
            />
          </span>
        </span>
      ))}
    </span>
  );
}
