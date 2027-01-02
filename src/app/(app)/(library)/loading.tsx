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
        <div className={`${block} mt-2 h-[312px] rounded-dialog min-[760px]:h-[264px]`} />
        <div className="mt-3 flex h-11 justify-end min-[760px]:mt-5 min-[900px]:h-9">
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
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <div className="flex flex-1 basis-full items-center gap-3 min-[760px]:basis-0">
              <div className={`${block} size-12 rounded-card`} />
              <div className="flex-1">
                <div className={`${line} w-48 max-w-full text-[22px] leading-snug`} />
                <div className={`${line} w-64 max-w-full text-sm [--wave:1]`} />
              </div>
            </div>
            <div className={`${block} h-11 w-40 [--wave:2] min-[900px]:h-[38px]`} />
            <div className={`${block} h-11 w-32 [--wave:2] min-[900px]:h-[38px]`} />
          </div>
          <div className="divide-y divide-border">
            {/* The blocks inside take their row's place in the wave. */}
            {[0, 1, 2].map((row) => (
              <div key={row} style={{ "--wave": row + 3 } as CSSProperties} className="py-1">
                <div className="flex items-center gap-4 px-3 py-3">
                  <div className={`${block} h-[66px] w-[47px] rounded-[4px]`} />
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
