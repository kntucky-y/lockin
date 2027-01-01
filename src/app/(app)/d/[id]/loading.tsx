import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

const pane = "min-w-0 rounded-pane border border-border bg-surface p-4";

export default function Loading() {
  return (
    <>
      <header className="flex items-center gap-2 px-4 py-2">
        <Link href="/" className="flex min-h-11 items-center rounded-control px-3 hover:bg-text/7 min-[900px]:min-h-9">
          Library
        </Link>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>
      <main className="grid flex-1 grid-cols-[minmax(0,1fr)] gap-3 px-3 pb-3 min-[900px]:grid-cols-[52px_minmax(0,1.1fr)_minmax(0,1fr)]">
        <div aria-hidden="true" className="hidden min-[900px]:block" />
        <section aria-hidden="true" className={pane}>
          <div className="waiting h-7 rounded-control bg-sunk" />
          <div className="waiting mt-4 h-96 rounded-card bg-sunk [--wave:1]" />
        </section>
        <section aria-hidden="true" className={`${pane} hidden min-[900px]:block`}>
          <h2 className="font-semibold">Notes</h2>
        </section>
      </main>
      <p role="status" className="sr-only">
        Loading
      </p>
    </>
  );
}
