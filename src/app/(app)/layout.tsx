import type { ReactNode } from "react";
import { SkipOnClick } from "@/components/skip-on-click";
import { AutosaveProvider } from "@/lib/use-autosave";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipOnClick />
      <AutosaveProvider>{children}</AutosaveProvider>
    </div>
  );
}
