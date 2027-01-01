import { Check, RotateCcw } from "lucide-react";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import type { MarkState } from "@/lib/types";

const choices = [
  { state: "look_again", label: "Look again", key: "L", Icon: RotateCcw },
  { state: "got_it", label: "Got it", key: "G", Icon: Check },
] as const;

type PageEndsProps = { page: number; state: MarkState | undefined; current: boolean; onMark: (page: number, state: MarkState | null) => void };

/** Right where reading a page finishes. */
export function PageEnds({ page, state, current, onMark }: PageEndsProps) {
  return (
    // Left out of a selection that runs on to the next page.
    <div className="flex h-full items-center gap-1 text-sm select-none">
      <span className="mr-auto text-muted tabular-nums">Page {page}</span>
      {choices.map((choice) => {
        const pressed = state === choice.state;
        return (
          <button
            key={choice.state}
            type="button"
            aria-label={`${choice.label}, page ${page}`}
            aria-pressed={pressed}
            // The keyboard reaches the page being read. Two stops for every page would bury the notes after them.
            tabIndex={current ? 0 : -1}
            onClick={() => onMark(page, pressed ? null : choice.state)}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-control border px-3 transition duration-200 ease-soft active:scale-[0.98] min-[900px]:min-h-9",
              pressed ? "border-transparent bg-accent font-medium" : "border-border bg-surface hover:-translate-y-px",
            )}
          >
            <choice.Icon {...icon} size={16} />
            {choice.label}
            {current && (
              <kbd aria-hidden="true" className="rounded-[4px] border border-current px-1 font-sans text-xs opacity-60 [@media(hover:none)]:hidden">
                {choice.key}
              </kbd>
            )}
          </button>
        );
      })}
    </div>
  );
}
