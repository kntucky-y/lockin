"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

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

  // The last message stays while it fades out.
  const [last, setLast] = useState(message);
  if (message && message !== last) setLast(message);
  const text = message ?? last;
  // A timer, not animationend: a user style or a tool can stop that from ever firing.
  useEffect(() => {
    if (message) return;
    const timeout = window.setTimeout(() => setLast(null), 150);
    return () => window.clearTimeout(timeout);
  }, [message]);

  // The live region stays mounted, since screen readers can miss one that arrives with its text.
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center">
      {text && (
        <div
          className={cn(
            message ? "pointer-events-auto animate-toast-in" : "animate-toast-out",
            "flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-card bg-text py-1 pl-4 text-surface",
            action ? "pr-1.5" : "pr-4",
          )}
        >
          <span className="min-w-0 wrap-anywhere">{text}</span>
          {action && (
            <button
              type="button"
              onClick={() => {
                // First, so a message the action shows isn't the one closed.
                close.current();
                action.onClick();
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
