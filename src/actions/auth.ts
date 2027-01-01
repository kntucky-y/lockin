"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";

const FAILED = "/sign-in?problem=google";

export async function signInWithGoogle(): Promise<void> {
  let url: unknown;
  try {
    // Full addresses, because the auth service would read a path as one on its own host.
    const { data } = await auth.signIn.social({
      provider: "google",
      callbackURL: new URL("/", env.appUrl()).href,
      errorCallbackURL: new URL(FAILED, env.appUrl()).href,
    });
    url = data?.url;
  } catch {
    url = undefined;
  }
  redirect(typeof url === "string" ? url : FAILED);
}
