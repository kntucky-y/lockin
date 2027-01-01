"use client";

import Link from "next/link";
import { useTransition } from "react";
import { SignOut } from "@/components/sign-out";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

// Says nothing of what went wrong: the server's log has that.
export default function Problem({ retry }: { error: unknown; retry: () => void }) {
  const [busy, startTransition] = useTransition();
  return (
    <>
      <header className="flex items-center justify-end gap-2 px-4 py-2">
        <ThemeToggle />
        <SignOut />
      </header>
      <main className="flex flex-1 animate-rise flex-col items-center justify-center gap-4 p-6 pb-16 text-center">
        <h1 className="text-[22px] leading-snug font-semibold">{"This page didn't load."}</h1>
        <p role="alert" className="max-w-[34ch] text-muted">
          Check your connection, then try again.
        </p>
        <Button busy={busy} onClick={() => startTransition(retry)}>
          Try again
        </Button>
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
          Go to your Library
        </Link>
      </main>
    </>
  );
}
