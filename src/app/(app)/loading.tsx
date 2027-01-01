import { LibraryFrame } from "@/components/library/frame";

const block = "rounded-control bg-sunk";

export default function Loading() {
  return (
    <LibraryFrame
      nav={
        <div aria-hidden="true" className="flex gap-1 overflow-hidden p-1 min-[900px]:flex-col min-[900px]:self-start min-[900px]:py-2">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-11 w-32 shrink-0 rounded-control bg-text/5 min-[900px]:h-9 min-[900px]:w-full" />
          ))}
        </div>
      }
    >
      <p role="status" className="sr-only">
        Loading your library
      </p>
      <div aria-hidden="true">
        <div className={`${block} h-9 w-64 max-w-full`} />
        <div className={`${block} mt-1 h-4 w-40`} />
        <div className={`${block} mt-3 mb-4 h-11 w-36 min-[900px]:mb-8 min-[900px]:h-9`} />
        <div className="divide-y divide-border">
          {[0, 1, 2].map((row) => (
            <div key={row} className="px-3 py-4">
              <div className={`${block} h-5 w-1/2`} />
              <div className={`${block} mt-1 h-4 w-1/4`} />
            </div>
          ))}
        </div>
      </div>
    </LibraryFrame>
  );
}
