"use client";

import { Moon, Sun } from "lucide-react";
import { icon } from "@/components/ui/icon";
import { toggleTheme, useTheme } from "@/lib/use-theme";

export function ThemeToggle() {
  const theme = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="grid size-11 place-items-center rounded-control text-muted transition duration-200 hover:bg-text/7 hover:text-text active:scale-95"
    >
      <Moon {...icon} className="dark:hidden" />
      <Sun {...icon} className="hidden dark:block" />
    </button>
  );
}
