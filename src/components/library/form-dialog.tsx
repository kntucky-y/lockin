"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useSave } from "@/components/library/use-save";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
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
  action: (form: FormData) => Promise<T>;
  onSaved?: (result: T | ActionResult) => void;
  children: (errors: Partial<Record<string, string>>) => ReactNode;
};

export function FormDialog<T extends ActionResult>({ dialog, ...props }: FormProps<T> & { dialog: ReturnType<typeof useFormDialog> }) {
  const titleId = useId();
  return (
    <Dialog open={dialog.open} titleId={titleId} onClose={dialog.hide}>
      <Form key={dialog.key} {...props} titleId={titleId} open={dialog.open} close={dialog.hide} />
    </Dialog>
  );
}

function Form<T extends ActionResult>({
  title,
  titleId,
  submitLabel,
  open,
  close,
  action,
  onSaved,
  children,
}: FormProps<T> & { titleId: string; open: boolean; close: () => void }) {
  const { busy, save } = useSave();
  const [result, setResult] = useState<ActionResult>({ ok: true });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [result]);

  return (
    // onSubmit rather than action, so React doesn't clear what was typed when the server says no.
    <form
      ref={form}
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        // A dialog on its way out still takes Enter.
        if (!open) return;
        const typed = new FormData(event.currentTarget);
        save(
          () => action(typed),
          (next) => {
            if (!next.ok) return setResult(next);
            close();
            onSaved?.(next);
          },
        );
      }}
    >
      <h2 id={titleId} className="text-[22px] leading-snug font-semibold">
        {title}
      </h2>
      {children(result.fields ?? {})}
      {result.message && (
        <p role="alert" className="text-danger">
          {result.message}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="plain" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" busy={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
