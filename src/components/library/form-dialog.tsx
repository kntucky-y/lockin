"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useSave } from "@/components/library/use-save";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";

/** Open state for a FormDialog. The key gives every opening a fresh form. */
export function useFormDialog() {
  const [state, setState] = useState({ open: false, key: 0 });
  return {
    ...state,
    show: () => setState(({ key }) => ({ open: true, key: key + 1 })),
    hide: () => setState(({ key }) => ({ open: false, key })),
  };
}

type FormProps<T extends ActionResult> = {
  title: string;
  submitLabel: string;
  /** For deleting: the safe button is the one that stands out. */
  danger?: boolean;
  onClosed?: () => void;
  action: (form: FormData) => Promise<T>;
  onSaved?: (result: T | ActionResult) => void;
  children: (errors: Partial<Record<string, string>>) => ReactNode;
};

// One Session for each opening, so a save still on its way belongs to the form that sent it.
export function FormDialog<T extends ActionResult>({ dialog, ...props }: FormProps<T> & { dialog: ReturnType<typeof useFormDialog> }) {
  const [lost, setLost] = useState<string | null>(null);
  return (
    <>
      <Session key={dialog.key} {...props} dialog={dialog} onLost={setLost} />
      {/* Waits for a newer dialog to close, since nothing behind a modal is announced. */}
      <Toast message={dialog.open ? null : lost} onClose={() => setLost(null)} />
    </>
  );
}

function Session<T extends ActionResult>({
  dialog,
  title,
  submitLabel,
  danger = false,
  onClosed,
  action,
  onSaved,
  onLost,
  children,
}: FormProps<T> & { dialog: ReturnType<typeof useFormDialog>; onLost: (message: string) => void }) {
  const titleId = useId();
  const { busy, save } = useSave();
  const [result, setResult] = useState<ActionResult>({ ok: true });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [result]);

  return (
    <Dialog open={dialog.open} titleId={titleId} busy={busy} onClose={dialog.hide} onClosed={onClosed}>
      {/* onSubmit rather than action, so React doesn't clear what was typed when the server says no. */}
      <form
        ref={form}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          // A dialog on its way out still takes Enter.
          if (!dialog.open) return;
          const typed = new FormData(event.currentTarget);
          save(
            () => action(typed),
            (next) => {
              // The element, not our state: a browser's own close reaches React a moment later.
              // Null once a newer opening has replaced this form.
              if (!form.current?.closest("dialog")?.open) {
                if (!next.ok) onLost(`Not saved. ${next.message ?? Object.values(next.fields ?? {})[0]}`);
                return;
              }
              if (!next.ok) return setResult(next);
              dialog.hide();
              onSaved?.(next);
            },
          );
        }}
      >
        <h2 id={titleId} className="text-[22px] leading-snug font-semibold wrap-anywhere">
          {title}
        </h2>
        {children(result.fields ?? {})}
        {result.message && (
          <p role="alert" className="text-danger">
            {result.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant={danger ? "primary" : "plain"} onClick={dialog.hide} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant={danger ? "danger" : "primary"} busy={busy} className={danger ? "order-first" : undefined}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
