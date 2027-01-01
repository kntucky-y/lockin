import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { SaveStatus } from "@/components/save-status";
import { icon } from "@/components/ui/icon";

type Total = { label: string; icon: ReactNode; value: ReactNode };

// Shared with loading.tsx, so the waiting screen is the real layout.
type Props = { person: ReactNode; card: ReactNode; totals: Total[]; owner?: string; notice?: string; replay?: ReactNode };

export function ProfileFrame({ person, card, totals, owner, notice, replay }: Props) {
  return (
    <>
      <header className="relative mx-auto flex w-full max-w-[640px] items-center gap-3 px-3 pt-3 pb-6">
        <Link href="/" transitionTypes={["screen"]} aria-label="Back to Library" className="grid size-11 shrink-0 place-items-center rounded-control hover:bg-text/7">
          <ArrowLeft {...icon} />
        </Link>
        {person}
        {/* Under the name, which can be long, so the two never compete for room. */}
        <SaveStatus owner={owner} className="absolute inset-x-4 bottom-0.5" />
      </header>
      {/* The layout is already there while loading, so only this fades over to what arrives. */}
      <ViewTransition enter={{ screen: "screen-in", default: "none" }} exit={{ screen: "screen-out", default: "fade-out" }} default="none">
        <main className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-4 px-3 pt-1 pb-4">
          {notice && (
            <p role="alert" className="px-1 text-danger">
              {notice}
            </p>
          )}
          <section aria-label="Streak" className="rounded-card border border-border bg-surface p-4 min-[640px]:p-6">
            {card}
          </section>
          <ul data-tour="totals" className="divide-y divide-border px-1">
            {totals.map((total) => (
              <li key={total.label} className="flex items-center gap-3 py-3">
                <span className="text-muted">{total.icon}</span>
                {total.label}
                <span className="ml-auto font-semibold tabular-nums">{total.value}</span>
              </li>
            ))}
          </ul>
          {replay}
        </main>
      </ViewTransition>
    </>
  );
}
