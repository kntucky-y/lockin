import { ViewTransition, type ReactNode } from "react";
import { StreakLink } from "@/components/streak";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/cn";

// Shared with loading.tsx, so the waiting screen is the real layout.
type FrameProps = { nav?: ReactNode; days?: string[]; name?: string; children: ReactNode };

export function LibraryFrame({ nav, days, name, children }: FrameProps) {
  return (
    <>
      <header className="flex items-center justify-between gap-2 px-4 py-2">
        <b className="text-[17px] font-semibold">Lockin</b>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <StreakLink days={days} name={name} />
        </div>
      </header>
      {/* Fades out over what replaces it: the page over its loading screen. */}
      <ViewTransition enter={{ screen: "screen-in", default: "none" }} exit={{ screen: "screen-out", default: "fade-out" }} default="none">
        <main
          className={cn(
            "grid flex-1 grid-cols-[minmax(0,1fr)] gap-1 px-3 pb-3 min-[900px]:gap-3",
            nav ? "grid-rows-[auto_1fr] min-[900px]:grid-cols-[232px_minmax(0,1fr)] min-[900px]:grid-rows-1" : "grid-rows-1",
          )}
        >
          {nav}
          <section className="min-w-0 rounded-pane border border-border bg-surface px-4 py-4 min-[900px]:px-8 min-[900px]:py-6">
            <div className="mx-auto w-full max-w-[860px] min-[900px]:py-4">{children}</div>
          </section>
        </main>
      </ViewTransition>
    </>
  );
}
