import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { SearchField, SearchProvider, SearchResults } from "@/components/library/search-box";
import { Logo } from "@/components/logo";
import { SaveStatus } from "@/components/save-status";
import { StreakLink } from "@/components/streak";
import { ThemeToggle } from "@/components/theme-toggle";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { tint } from "@/lib/hue";
import type { SubjectColor } from "@/lib/types";

// Shared with loading.tsx, so the waiting screen is the real layout.
type FrameProps = { days?: string[]; name?: string; owner?: string; back?: string; /** Where `back` goes, in words. */ backTo?: string; /** The children fill a sheet of paper, white in both themes. */ paper?: boolean; /** The children fill the screen and scroll by themselves. */ panes?: boolean; /** The waiting screen has the field, but nothing to search yet. */ search?: "ready" | "waiting"; /** The page takes the chosen subject's. */ color?: SubjectColor; children: ReactNode };

// The Library has open space beside it, and its header lines up with what is under it.
const wide = "min-[900px]:px-[max(24px,calc(50%-536px))]";

export function LibraryFrame({ days, name, owner, back, backTo = "Library", paper, panes, search, color, children }: FrameProps) {
  // On the two parts and not around them: a page inside a wrapper of its own gets no fade when it leaves.
  const page = color && "tinted bg-(--page) transition-colors duration-600 ease-soft";
  const frame = (
    <>
      {/* On a phone the save status has a line of its own, kept even while it says nothing. */}
      <header style={color && tint(color)} className={cn("relative flex items-center gap-2 px-4 py-2 max-sm:flex-wrap max-sm:pb-7 print:hidden", search && wide, page)}>
        {back ? (
          <Link data-quiet="" href={back} transitionTypes={["screen"]} className="-ml-2 flex min-h-11 items-center gap-2 rounded-control px-2 transition-colors duration-200 hover:bg-text/7 min-[900px]:min-h-9">
            <ArrowLeft {...icon} />
            {backTo}
          </Link>
        ) : (
          <b className="flex items-center gap-2 text-[17px] font-semibold">
            <Logo size={24} />
            Lockin
          </b>
        )}
        {search && <SearchField className="max-sm:order-last max-sm:basis-full sm:ml-4 sm:w-72" />}
        <SaveStatus owner={owner} className="justify-end max-sm:absolute max-sm:inset-x-4 max-sm:bottom-1 max-sm:justify-start sm:flex-1" />
        <div data-quiet="" className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <StreakLink days={days} name={name} />
        </div>
      </header>
      {/* Fades out over what replaces it: the page over its loading screen. */}
      <ViewTransition enter={{ screen: "screen-in", default: "none" }} exit={{ screen: "screen-out", default: "fade-out" }} default="none">
        {panes ? (
          // Out of the flow inside, so a long pane can't make the page itself grow.
          <main className="relative min-h-[420px] flex-1">{children}</main>
        ) : search ? (
          <main style={color && tint(color)} className={cn("flex-1 px-4 pb-8", wide, page)}>
            <SearchResults>{children}</SearchResults>
          </main>
        ) : (
          <main className="grid flex-1 grid-cols-[minmax(0,1fr)] px-3 pb-3 print:block print:p-0">
            <section className={cn("min-w-0 rounded-pane border border-border bg-surface px-4 py-4 min-[900px]:px-8 min-[900px]:py-6 print:border-0 print:p-0", paper && "light text-text")}>
              <div className="mx-auto w-full max-w-[860px] min-[900px]:py-4">{children}</div>
            </section>
          </main>
        )}
      </ViewTransition>
    </>
  );
  return search === "ready" ? <SearchProvider>{frame}</SearchProvider> : frame;
}
