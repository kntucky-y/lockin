"use client";

import { useState } from "react";
import { TYPING_MS } from "@/components/study/keyword-list";
import { TextArea } from "@/components/ui/field";
import { MAX_SUMMARY } from "@/lib/limits";
import type { Summary } from "@/lib/types";

type PageSummaryProps = {
  /** The page being read. */
  page: number;
  summaries: Summary[];
  onSave: (page: number, body: string, delayMs: number) => void;
};

/** What the page says, in the reader's own words. */
export function PageSummary({ page, summaries, onSave }: PageSummaryProps) {
  // While the cursor is in it, it stays on its page, so nothing typed lands on another one.
  const [held, setHeld] = useState<number | null>(null);
  const at = held ?? page;
  return (
    <div data-tour="summary" className="mb-6">
      <TextArea
        // A new field for each page, so Undo can't bring back another page's words.
        key={at}
        label={`Page ${at} in your own words`}
        rows={2}
        maxLength={MAX_SUMMARY}
        value={summaries.find((summary) => summary.page === at)?.body ?? ""}
        onFocus={() => setHeld(at)}
        // Another window coming to the front isn't leaving it.
        onBlur={(event) => event.target !== document.activeElement && setHeld(null)}
        onChange={(event) => onSave(at, event.target.value, TYPING_MS)}
        className="field-sizing-content min-h-16 resize-none"
      />
    </div>
  );
}
