"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useTransition } from "react";
import { failed, type ActionResult } from "@/lib/action-result";

/** Runs a server action, dropping any call made while one is still on its way. */
export function useSave() {
  const lock = useRef(false);
  const [busy, startTransition] = useTransition();

  function save<T extends ActionResult>(action: () => Promise<T>, then: (result: T | ActionResult) => void) {
    // The disabled button arrives a render later than a second submit can.
    if (lock.current) return;
    lock.current = true;
    startTransition(async () => {
      let result: T | ActionResult;
      try {
        result = await action();
      } catch (error) {
        // A redirect to sign-in arrives as a throw, and Next has to see it.
        unstable_rethrow(error);
        result = failed("Lockin couldn't save that. Check your connection and try again.");
      }
      lock.current = false;
      then(result);
    });
  }

  return { busy, save };
}
