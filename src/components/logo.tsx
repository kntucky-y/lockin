import { cn } from "@/lib/cn";

// A notebook with one line lit. Always beside the name, so screen readers skip it.
// src/app/icon.svg and apple-icon.png are the same drawing: change them together.
export function Logo({ size, sweep = false }: { size: number; sweep?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path fill="currentColor" d="M6.6 2v20h-.1A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2zM8.2 2h9.3A2.5 2.5 0 0 1 20 4.5v15a2.5 2.5 0 0 1-2.5 2.5H8.2z" />
      <path strokeWidth="1.5" strokeLinecap="round" d="M11.2 6.5h5.6M11.2 17.5h3.6" className="stroke-bg/50" />
      <rect x="10.4" y="10" width="7.4" height="4" rx="1.4" className={cn("fill-lit", sweep && "origin-left animate-sweep [animation-delay:400ms] [transform-box:fill-box]")} />
    </svg>
  );
}
