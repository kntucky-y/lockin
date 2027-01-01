"use client";

import { useEffect } from "react";

// React holds the next screen until a view transition ends, so a click ends the one running.
export function SkipOnClick() {
  useEffect(() => {
    // shortcut: a browser without activeViewTransition waits out the 300 ms instead.
    const skip = () => document.activeViewTransition?.skipTransition();
    document.addEventListener("click", skip, true);
    return () => document.removeEventListener("click", skip, true);
  }, []);
  return null;
}
