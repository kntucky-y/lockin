import { signOut } from "@/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireViewer } from "@/lib/viewer";

export default async function Library() {
  await requireViewer();

  return (
    <>
      <header className="flex items-center justify-between gap-2 px-4 py-2">
        <b className="text-lg font-semibold">Lockin</b>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <form action={signOut}>
            <SubmitButton variant="plain">Sign out</SubmitButton>
          </form>
        </div>
      </header>
      <main className="animate-rise px-4 py-6">
        <h1 className="text-[28px] font-semibold">Library</h1>
      </main>
    </>
  );
}
