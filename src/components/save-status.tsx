"use client";

import { TriangleAlert } from "lucide-react";
import { useId, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/field";
import { icon } from "@/components/ui/icon";
import { Toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { Change } from "@/lib/schemas";
import { problemOf, useAutosave } from "@/lib/use-autosave";

const textOf = (changes: Change[]) =>
  changes
    .flatMap((change) => {
      if (change.type === "saveNote") return [[change.note.term, change.note.meaning].filter(Boolean).join("\n")];
      return change.type === "saveSummary" && change.body.trim() ? [`Page ${change.page}\n${change.body}`] : [];
    })
    .join("\n\n");

// One line of fixed height, placed by the header, so new words never move the page.
// A loading screen has no owner and shows what the last page did.
export function SaveStatus({ owner, className }: { owner?: string; className?: string }) {
  const { status, waited, outbox, dismiss, claim } = useAutosave();
  // Before anything can be typed, so a change is never queued for the person shown before.
  useLayoutEffect(() => {
    if (owner) claim(owner);
  }, [owner, claim]);
  // The text to copy by hand, when the browser wouldn't.
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const titleId = useId();

  const problem = problemOf(status);
  const words = problem || (status.kind === "saving" ? "Saving" : "Saved");
  const refused = status.refused && status.kind !== "signed-out" ? (outbox?.refused() ?? []) : [];
  const copyable = textOf(refused);

  async function settle() {
    if (copyable) {
      try {
        await navigator.clipboard.writeText(copyable);
      } catch {
        setText(copyable);
        setOpen(true);
        return;
      }
      setCopied(true);
    }
    dismiss(refused);
  }

  return (
    <div className={cn("flex h-5 min-w-0 items-center gap-2 text-sm whitespace-nowrap", className)}>
      {waited && (
        <>
          {/* Keyed, so each new message fades in. */}
          <span key={words} className={cn("flex animate-arrive items-center gap-1", problem ? "text-danger" : "text-muted")}>
            {problem && <TriangleAlert {...icon} size={14} />}
            {status.kind === "signed-out" ? (
              <span>
                Signed out.{" "}
                {/* A full page load, so the browser can warn about changes only this tab holds. */}
                <a href="/sign-in" className="relative font-semibold underline underline-offset-2 after:absolute after:-inset-x-1 after:-inset-y-0.5">
                  Sign in
                </a>{" "}
                to save
              </span>
            ) : (
              words
            )}
          </span>
          {refused.length > 0 && (
            // 24px and no more, or it would take taps meant for the buttons above and below this line.
            <button
              type="button"
              onClick={settle}
              className="h-6 shrink-0 rounded-control px-2 font-semibold underline underline-offset-2 transition-colors duration-200 hover:bg-text/7"
            >
              {copyable ? "Copy text" : "Dismiss"}
            </button>
          )}
        </>
      )}
      <Toast message={copied ? "Text copied" : null} onClose={() => setCopied(false)} />
      <Dialog open={open} titleId={titleId} onClose={() => setOpen(false)}>
        <div className="grid gap-4 whitespace-normal">
          <h2 id={titleId} className="text-[22px] leading-snug font-semibold">
            Copy this text
          </h2>
          <p className="text-muted">Your browser didn&apos;t allow copying. Select the text and copy it yourself.</p>
          <TextArea label="Your notes" readOnly rows={8} value={text} onFocus={(event) => event.target.select()} />
          <Button variant="quiet" onClick={() => setOpen(false)} className="justify-self-end">
            Close
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
