import type { Metadata } from "next";
import { signInWithGoogle } from "@/actions/auth";
import { Logo } from "@/components/logo";
import { MarkSignIn } from "@/components/mark-sign-in";
import { SubmitButton } from "@/components/submit-button";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Sign in" };

type Params = { problem?: string; error?: string; neon_auth_session_verifier?: string };

export default async function SignIn({ searchParams }: { searchParams: Promise<Params> }) {
  const { problem, error, neon_auth_session_verifier: verifier } = await searchParams;
  const message =
    problem === "session"
      ? "Lockin couldn't check your sign-in. Try again."
      : (problem || error || verifier) && "Google sign-in didn't finish. Try again.";

  return (
    <div className="flex min-h-dvh flex-col">
      <MarkSignIn />
      <header className="flex justify-end px-4 py-2">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 animate-rise flex-col items-center justify-center gap-4 p-6 pb-16 text-center">
        <Logo size={56} sweep />
        <h1 className="text-[28px] font-semibold">Lockin</h1>
        <p className="max-w-[34ch] text-muted">Read, explain and review your class notes and PDFs in one place.</p>
        <form action={signInWithGoogle}>
          <SubmitButton className="min-h-12 px-6 min-[900px]:min-h-12">Continue with Google</SubmitButton>
        </form>
        {message && (
          <p role="alert" className="text-danger">
            {message}
          </p>
        )}
      </main>
    </div>
  );
}
