"use client";

import { useEffect } from "react";
import { forgetPdfs } from "@/lib/pdf-files";
import { markSignIn } from "@/lib/sign-in-mark";

export function MarkSignIn() {
  useEffect(() => {
    markSignIn();
    // However the last person left, signing out or timing out, their PDFs don't stay behind.
    void forgetPdfs();
  }, []);
  return null;
}
