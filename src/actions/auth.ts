"use server";

import { cookies } from "next/headers";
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

export async function signOut(): Promise<void> {
  // The cookies below go either way. The line carries no detail, so nothing personal is logged.
  const unconfirmed = () => console.error("Sign-out: the auth service did not confirm it.");
  try {
    const { error } = await auth.signOut();
    if (error) unconfirmed();
  } catch {
    unconfirmed();
  }
  // The service only clears them when it answers, and this browser must be signed out either way.
  const store = await cookies();
  for (const { name } of store.getAll()) {
    if (name.startsWith("__Secure-neon-auth")) store.set(name, "", { maxAge: 0, path: "/", secure: true, httpOnly: true });
  }
  redirect("/sign-in");
}
