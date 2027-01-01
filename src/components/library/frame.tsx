import { LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

// Shared with loading.tsx, so the waiting screen is the real layout.
export function LibraryFrame({ nav, children }: { nav?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="flex items-center justify-between gap-2 px-4 py-2">
        <b className="text-[17px] font-semibold">Lockin</b>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <form action={signOut}>
            <SubmitButton variant="plain">
              <LogOut {...icon} />
              Sign out
            </SubmitButton>
          </form>
        </div>
      </header>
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
    </>
  );
}
