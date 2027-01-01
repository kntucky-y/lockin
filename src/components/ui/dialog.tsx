'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  titleId: string;
  /** Escape and the backdrop do nothing meanwhile. */
  busy?: boolean;
  onClose(): void;
  onClosed?(): void;
  children: ReactNode;
}

const exitFallback = 400;

// A native modal dialog that animates out before it closes, then returns focus to its opener.
export function Dialog({ open, titleId, busy = false, onClose, onClosed, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const pressStartedOnBackdrop = useRef(false);
  const closed = useRef(onClosed);

  useEffect(() => {
    closed.current = onClosed;
  });

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open) {
      if (!element.open) {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        element.removeAttribute('data-closing');
        element.showModal();
      }
      return;
    }
    if (!element.open) return;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      element.removeEventListener('animationend', onAnimationEnd);
      clearTimeout(timer);
      element.removeAttribute('data-closing');
      element.close();
      const previous = opener.current;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      closed.current?.();
    };
    const onAnimationEnd = (event: AnimationEvent) => {
      if (event.target === element && event.animationName === 'dialog-out') finish();
    };
    element.addEventListener('animationend', onAnimationEnd);
    element.setAttribute('data-closing', '');
    // Closes even if the exit animation never runs.
    const timer = setTimeout(finish, exitFallback);
    return finish;
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className="dialog text-left"
      aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      // A browser can still force-close on a repeated Escape, so state follows the element.
      onClose={event => {
        // The event is queued, so one from an earlier close can land after the dialog reopened.
        if (!open || event.currentTarget.open) return;
        onClose();
        closed.current?.();
      }}
      onPointerDown={event => {
        pressStartedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={event => {
        if (!busy && pressStartedOnBackdrop.current && event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
