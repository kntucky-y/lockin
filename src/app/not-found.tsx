import type { Metadata } from "next";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end px-4 py-2">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 animate-rise flex-col items-center justify-center gap-4 p-6 pb-16 text-center">
        <h1 className="text-[22px] leading-snug font-semibold">{"This page doesn't exist."}</h1>
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
          Go to your Library
        </Link>
      </main>
    </div>
  );
}
