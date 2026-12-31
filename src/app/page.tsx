import { ThemeToggle } from "@/components/theme-toggle";

export default function Home() {
  return (
    <header className="flex items-center justify-between gap-2 px-4 py-2">
      <b className="text-lg font-semibold">Lockin</b>
      <ThemeToggle />
    </header>
  );
}
