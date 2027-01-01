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

// Shared with loading.tsx, so the waiting screen is the real layout.
type FrameProps = { nav?: ReactNode; days?: string[]; name?: string; owner?: string; back?: string; /** The children fill the screen and scroll by themselves. */ panes?: boolean; /** The waiting screen has the field, but nothing to search yet. */ search?: "ready" | "waiting"; children: ReactNode };

export function LibraryFrame({ nav, days, name, owner, back, panes, search, children }: FrameProps) {
  const frame = (
    <>
      {/* On a phone the save status has a line of its own, kept even while it says nothing. */}
      <header className="relative flex items-center gap-2 px-4 py-2 max-sm:flex-wrap max-sm:pb-7">
        {back ? (
          <Link href={back} transitionTypes={["screen"]} className="-ml-2 flex min-h-11 items-center gap-2 rounded-control px-2 transition-colors duration-200 hover:bg-text/7 min-[900px]:min-h-9">
            <ArrowLeft {...icon} />
            Library
          </Link>
        ) : (
          // As wide as the subjects under it, so the search field starts where the pane does.
          <b className={cn("flex items-center gap-2 text-[17px] font-semibold", search && "min-[900px]:w-[232px]")}>
            <Logo size={24} />
            Lockin
          </b>
        )}
        {search && <SearchField className="max-sm:order-last max-sm:basis-full sm:w-72" />}
        <SaveStatus owner={owner} className="justify-end max-sm:absolute max-sm:inset-x-4 max-sm:bottom-1 max-sm:justify-start sm:flex-1" />
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <StreakLink days={days} name={name} />
        </div>
      </header>
      {/* Fades out over what replaces it: the page over its loading screen. */}
      <ViewTransition enter={{ screen: "screen-in", default: "none" }} exit={{ screen: "screen-out", default: "fade-out" }} default="none">
        {panes ? (
          // Out of the flow inside, so a long pane can't make the page itself grow.
          <main className="relative min-h-[420px] flex-1">{children}</main>
        ) : (
        <main
          className={cn(
            "grid flex-1 grid-cols-[minmax(0,1fr)] gap-1 px-3 pb-3 min-[900px]:gap-3",
            nav ? "grid-rows-[auto_1fr] min-[900px]:grid-cols-[232px_minmax(0,1fr)] min-[900px]:grid-rows-1" : "grid-rows-1",
          )}
        >
          {nav}
          <section className="min-w-0 rounded-pane border border-border bg-surface px-4 py-4 min-[900px]:px-8 min-[900px]:py-6">
            <div className="mx-auto w-full max-w-[860px] min-[900px]:py-4">{search ? <SearchResults>{children}</SearchResults> : children}</div>
          </section>
        </main>
        )}
      </ViewTransition>
    </>
  );
  return search === "ready" ? <SearchProvider>{frame}</SearchProvider> : frame;
}
