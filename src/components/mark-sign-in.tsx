"use client";

import { useEffect } from "react";
import { markSignIn } from "@/lib/sign-in-mark";

export function MarkSignIn() {
  useEffect(markSignIn, []);
  return null;
}
