import type { CSSProperties } from "react";
import { LibraryFrame } from "@/components/library/frame";
import { block, line } from "@/components/ui/waiting";

export default function Loading() {
  return (
    <LibraryFrame search="waiting">
      <p role="status" className="sr-only">
        Loading your library
      </p>
      {/* The heights are the Library's own, so nothing moves when it arrives. */}
      <div aria-hidden="true">
        <div className="flex h-11 justify-end sm:mt-4 min-[900px]:h-9">
          <div className={`${block} w-32`} />
        </div>
        <div className="relative max-[899px]:-mx-4">
          <div className="shelf justify-center overflow-hidden px-0">
            {[0, 1, 2, 3, 4].map((item) => (
              <span key={item} className="shelf-slot">
                <span style={{ "--wave": item } as CSSProperties} className={`${block} notebook`} />
              </span>
            ))}
          </div>
        </div>
        <section className="mt-6">
          <div className="flex h-11 items-start min-[900px]:h-9">
            <div className={`${line} w-64 max-w-full text-[28px] leading-tight`} />
          </div>
          <div className={`${line} w-40 text-sm [--wave:1]`} />
          <div className="mt-3 mb-4 flex h-11 gap-2 min-[900px]:mb-8 min-[900px]:h-[38px]">
            <div className={`${block} w-32 [--wave:2]`} />
            <div className={`${block} w-40 [--wave:2]`} />
          </div>
          <div className="divide-y divide-border">
            {/* The blocks inside take their row's place in the wave. */}
            {[0, 1, 2].map((row) => (
              <div key={row} style={{ "--wave": row + 3 } as CSSProperties} className="py-1">
                <div className="flex gap-3 px-3 py-3">
                  <div className="flex h-[1lh] shrink-0 items-center text-base">
                    <div className={`${block} size-4`} />
                  </div>
                  <div className="flex-1">
                    <div className={`${line} w-1/2 text-base`} />
                    <div className={`${line} w-1/4 text-sm`} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </LibraryFrame>
  );
}
