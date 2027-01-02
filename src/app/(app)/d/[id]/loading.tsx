"use client";

import { useParams } from "next/navigation";
import { useEffect, type CSSProperties } from "react";
import { LibraryFrame } from "@/components/library/frame";
import { Dots } from "@/components/study/dots";
import { block, line } from "@/components/ui/waiting";
import { recall, wait } from "@/lib/opening";

// The heights are the screen's own, so nothing moves when it arrives.
const heading = (
  <>
    <div className={`${line} w-72 max-w-full text-[28px] leading-tight`} />
    <div className="mb-3 flex min-h-11 items-center min-[900px]:mb-5 min-[900px]:min-h-9">
      <div className={`${line} w-40 text-sm [--wave:1]`} />
    </div>
  </>
);

const rows = (
  <>
    <div className={`${line} w-36 text-[17px] [--wave:2]`} />
    <div className="mt-2">
      {[0, 1, 2].map((row) => (
        <div key={row} style={{ "--wave": row + 3 } as CSSProperties} className="border-b border-border py-2.5">
          <div className={`${line} w-2/3`} />
        </div>
      ))}
    </div>
  </>
);

export default function Loading() {
  const { id } = useParams<{ id: string }>();
  // After a reload nothing is known yet, so it waits as a class note and leads to the first subject.
  const doc = recall(id);
  const isPdf = doc?.isPdf ?? false;
  useEffect(() => (isPdf ? wait(id) : undefined), [isPdf, id]);

  return (
    <LibraryFrame back={doc ? `/?s=${doc.subjectId}` : "/"} panes={isPdf}>
      <p role="status" className="sr-only">
        Loading your {isPdf ? "PDF" : "note"}
      </p>
      {isPdf ? (
        <div aria-hidden="true" className="absolute inset-0 flex flex-col">
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 px-3 pb-3 min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="flex flex-col overflow-hidden rounded-pane border border-border bg-surface">
              <div className="border-b border-border px-4 pt-1 pb-3">
                <div className="mb-1 flex min-h-11 items-center text-sm min-[900px]:min-h-9">
                  <div className={`${line} w-32`} />
                </div>
                <div className="waiting h-7 rounded-[5px] bg-border [--wave:1]" />
              </div>
              <div className="relative flex-1 overflow-hidden bg-sunk">
                <div className="absolute inset-x-4 top-4 bottom-0 overflow-hidden rounded-t-[4px]">
                  <Dots waiting />
                </div>
              </div>
            </div>
            <div className="overflow-hidden rounded-pane border border-border bg-surface px-4 py-4 max-[899px]:hidden min-[900px]:px-8 min-[900px]:py-6">
              {heading}
              <div className={`${line} w-48 [--wave:2]`} />
              <div className={`${block} mt-1 mb-6 h-16 [--wave:2]`} />
              {rows}
            </div>
          </div>
          {/* The height of the bar with PDF and Notes. */}
          <div className="border-t border-border bg-surface pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] min-[900px]:hidden">
            <div className="h-11" />
          </div>
        </div>
      ) : (
        <div aria-hidden="true" className="mx-auto max-w-[720px]">
          {heading}
          {rows}
        </div>
      )}
    </LibraryFrame>
  );
}
