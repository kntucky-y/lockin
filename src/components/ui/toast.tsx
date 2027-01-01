"use client";

import { useEffect, useRef } from "react";

type ToastProps = {
  message: string | null;
  action?: { label: string; onClick: () => void };
  onClose: () => void;
};

// Give it a new key to restart the timer when the same message shows again.
export function Toast({ message, action, onClose }: ToastProps) {
  // Held in a ref so a parent that re-renders can't keep restarting the timer.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  const duration = action ? 8000 : 3500;
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => close.current(), duration);
    return () => window.clearTimeout(timeout);
  }, [message, duration]);

  // The live region stays mounted, since screen readers can miss one that arrives with its text.
  return (
    <div role="status" className="fixed inset-x-4 bottom-6 z-50 flex justify-center">
      {message && (
        <div className="flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-card bg-text py-1 pr-1.5 pl-4 text-surface">
          <span className="min-w-0 wrap-anywhere">{message}</span>
          {action && (
            <button
              type="button"
              onClick={() => {
                action.onClick();
                close.current();
              }}
              className="min-h-11 rounded-control px-3 font-semibold hover:bg-surface/15 focus-visible:outline-surface min-[900px]:min-h-9"
            >
              {action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
