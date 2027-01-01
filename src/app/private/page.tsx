import type { Metadata } from "next";
import { signOut } from "@/actions/auth";
import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Private" };

export default function Private() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end px-4 py-2">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 animate-rise flex-col items-center justify-center gap-4 p-6 pb-16 text-center">
        <Logo size={56} sweep />
        <h1 className="text-[28px] font-semibold">Lockin</h1>
        <p className="text-muted">Lockin is private for now.</p>
        <form action={signOut}>
          <SubmitButton variant="quiet">Sign out</SubmitButton>
        </form>
      </main>
    </div>
  );
}
