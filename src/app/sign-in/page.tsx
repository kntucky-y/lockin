import type { Metadata } from "next";
import { signInWithGoogle } from "@/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ problem?: string; error?: string }> }) {
  const { problem, error } = await searchParams;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end px-4 py-2">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 animate-rise flex-col items-center justify-center gap-4 p-6 pb-16 text-center">
        <h1 className="text-[28px] font-semibold">Lockin</h1>
        <p className="max-w-[34ch] text-muted">Read, explain and review your class notes and PDFs in one place.</p>
        <form action={signInWithGoogle}>
          <SubmitButton className="min-h-12 px-6 min-[900px]:min-h-12">Continue with Google</SubmitButton>
        </form>
        {(problem || error) && (
          <p role="alert" className="text-danger">
            Google sign-in didn&apos;t finish. Try again.
          </p>
        )}
      </main>
    </div>
  );
}
