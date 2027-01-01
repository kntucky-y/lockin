"use client";

import { useEffect, useState, type ReactNode } from "react";
import { loadPicture } from "@/lib/pdf-files";
import type { LibraryDoc } from "@/lib/types";

/** The page on show, and its picture where this browser has one. */
export type Sheet = { page: number; ratio: number; url?: string };

// Width to height, as most paper is.
const PAPER = 1 / Math.SQRT2;

/** Null until the browser has been asked for the picture. */
export function useSheet(owner: string, { id, isPdf, lastPage, readAt }: LibraryDoc): Sheet | null {
  const [found, setFound] = useState<Sheet | "none" | null>(null);
  useEffect(() => {
    if (!isPdf) return;
    let live = true;
    let url = "";
    void (async () => {
      const kept = await loadPicture(id, owner);
      const image = new Image();
      if (kept && live) {
        image.src = url = URL.createObjectURL(kept.file);
        // One that can't be read is as good as none.
        await image.decode().catch(() => {});
      }
      if (live) setFound(kept && image.naturalHeight ? { page: kept.page, ratio: image.naturalWidth / image.naturalHeight, url } : "none");
    })();
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
    // It was read again since, so there may be a new picture.
  }, [id, isPdf, owner, readAt]);
  return found === "none" || !isPdf ? { page: lastPage, ratio: PAPER } : found;
}

export function sizeOf(sheet: Sheet | null, width: number, height: number): { width: number; height: number } {
  const ratio = sheet?.ratio ?? PAPER;
  const fit = Math.min(width, height * ratio);
  return { width: fit, height: fit / ratio };
}

type PictureProps = { sheet: Sheet | null; isPdf: boolean; /** The most it may take. */ width: number; height: number; className?: string; children?: ReactNode };

/** A page as it was left. White in both themes, like every page. */
export function PagePicture({ sheet, isPdf, width, height, className = "", children }: PictureProps) {
  return (
    <span aria-hidden="true" style={sizeOf(sheet, width, height)} className={`block overflow-hidden rounded-[4px] border border-(--sheet-edge) bg-(--sheet) ${className}`}>
      {sheet?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- it is in this browser already, so there is nothing to optimize.
        <img src={sheet.url} alt="" draggable={false} className="size-full animate-arrive" />
      ) : (
        <svg data-plain="" viewBox="0 0 100 141" preserveAspectRatio="xMidYMin slice" className="size-full fill-none stroke-(--sheet-line)">
          {isPdf ? (
            <path strokeWidth={2} strokeLinecap="round" d="M12 16H52M12 30H86M12 38H82M12 46H88M12 54H60M12 70H86M12 78H80M12 86H88M12 94H46M12 110H84M12 118H70" />
          ) : (
            <path className="stroke-(--sheet-rule)" strokeWidth={0.8} d="M0 26H100M0 40H100M0 54H100M0 68H100M0 82H100M0 96H100M0 110H100M0 124H100M18 0V141" />
          )}
        </svg>
      )}
      {children}
    </span>
  );
}
