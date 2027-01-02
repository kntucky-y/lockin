"use client";

import { useParams } from "next/navigation";
import type { CSSProperties } from "react";
import { LibraryFrame } from "@/components/library/frame";
import { line } from "@/components/ui/waiting";

export default function Loading() {
  const { id } = useParams<{ id: string }>();
  return (
    <LibraryFrame back={`/d/${id}`} backTo="Back to notes" paper>
      <p role="status" className="sr-only">
        Loading your study sheet
      </p>
      <div aria-hidden="true">
        <div className={`${line} w-72 max-w-full text-[28px] leading-tight`} />
        <div className={`${line} mt-1 mb-8 w-32 [--wave:1]`} />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} style={{ "--wave": row + 2 } as CSSProperties} className={`${line} mb-5 w-2/3`} />
        ))}
      </div>
    </LibraryFrame>
  );
}
