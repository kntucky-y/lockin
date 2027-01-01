"use client";

import { FileText } from "lucide-react";
import { StripBars } from "@/components/strip-bars";
import { Button } from "@/components/ui/button";
import { icon } from "@/components/ui/icon";
import { messageFor } from "@/lib/import-problems";
import { stripBars } from "@/lib/strip";
import { cancelUpload, sendAgain, type Upload } from "@/lib/uploads";

// As wide as the strip gets on a large screen, so it never needs measuring.
export const STRIP_WIDTH = 220;

type UploadRowProps = { item: { id: string; title: string; pageCount: number | null }; upload: Upload | undefined; onChoose: () => void };

/** A PDF that hasn't arrived yet. Without an upload in this tab, it stopped some time ago. */
export function UploadRow({ item, upload = { state: "stopped", share: 0 }, onChoose }: UploadRowProps) {
  const { state, share, message = messageFor("stopped") } = upload;
  const stopped = state === "stopped";
  const percent = Math.round(share * 100);
  const bars = stripBars(item.pageCount ?? 1, [], STRIP_WIDTH);

  return (
    <div className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-3 min-[900px]:grid-cols-[auto_minmax(0,1fr)_220px_auto] min-[900px]:gap-x-6">
      <span className="flex h-[1lh] items-center self-start text-muted">
        <FileText {...icon} />
      </span>
      <span className="grid min-w-0 min-[900px]:-ml-3">
        <strong className="text-base font-medium wrap-anywhere">{item.title}</strong>
        {stopped ? (
          // Spoken only when it stops in front of someone, not on every visit.
          <small role={upload.message ? "alert" : undefined} className="text-sm text-danger">
            {message}
          </small>
        ) : (
          <small className="text-sm text-muted tabular-nums">{state === "cancelling" ? "Cancelling" : `Uploading, ${percent}%`}</small>
        )}
      </span>
      {!stopped && (
        <span role="progressbar" aria-label={`Uploading ${item.title}`} aria-valuenow={percent} className="col-start-2 min-[900px]:col-start-3">
          <StripBars className="h-5" bars={bars.map((bar, index) => ({ ...bar, fill: Math.min(1, Math.max(0, share * bars.length - index)) }))} />
        </span>
      )}
      <span className="col-start-2 -ml-3 flex gap-1 min-[900px]:col-start-4 min-[900px]:ml-0">
        {stopped && (
          <Button variant="plain" className="font-medium" onClick={() => sendAgain(item.id) || onChoose()} aria-label={`Try again: ${item.title}`}>
            Try again
          </Button>
        )}
        <Button
          variant="plain"
          busy={state === "cancelling"}
          disabled={state === "done"}
          onClick={() => void cancelUpload(item.id)}
          aria-label={`${stopped ? "Delete" : "Cancel"}: ${item.title}`}
        >
          {stopped ? "Delete" : "Cancel"}
        </Button>
      </span>
    </div>
  );
}
