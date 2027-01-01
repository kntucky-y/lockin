import { cn } from "@/lib/cn";

/** Lines of dots in place of a page that isn't drawn yet, which then settle into it. Place it over the page. */
export function Dots({ waiting, className }: { waiting: boolean; className?: string }) {
  return <div aria-hidden="true" data-waiting={waiting} className={cn("dots motion-reduce:hidden", className)} />;
}
