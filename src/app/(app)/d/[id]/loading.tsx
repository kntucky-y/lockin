import type { CSSProperties } from "react";
import { LibraryFrame } from "@/components/library/frame";
import { line } from "@/components/ui/waiting";

export default function Loading() {
  return (
    <LibraryFrame back="/">
      <p role="status" className="sr-only">
        Loading your note
      </p>
      {/* The heights are the note's own, so nothing moves when it arrives. */}
      <div aria-hidden="true" className="mx-auto max-w-[720px]">
        <div className={`${line} w-72 max-w-full text-[28px] leading-tight`} />
        <div className={`${line} mt-1 mb-8 w-40 text-sm [--wave:1]`} />
        <div className={`${line} w-36 text-[17px] [--wave:2]`} />
        <div className="mt-2">
          {[0, 1, 2].map((row) => (
            <div key={row} style={{ "--wave": row + 3 } as CSSProperties} className="border-b border-border py-2.5">
              <div className={`${line} w-2/3`} />
            </div>
          ))}
        </div>
      </div>
    </LibraryFrame>
  );
}
