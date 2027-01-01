import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { isAllowed } from "@/lib/allowed";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";

export type Viewer = { id: string; name: string };

const UNREADABLE = "/sign-in?problem=session";

// The string is where to send someone who may not come in.
async function check(): Promise<Viewer | string> {
  try {
    // The cached cookie would outlive a sign-out by 5 minutes. A refresh sets cookies, which a page can't do.
    const { data, error } = await auth.getSession({ query: { disableCookieCache: "true", disableRefresh: "true" } });
    if (error) return UNREADABLE;
    if (!data?.user) return "/sign-in";
    return isAllowed(data.user, env.allowedEmails()) ? { id: data.user.id, name: data.user.name ?? "" } : "/private";
  } catch (error) {
    // Next signals "render this per request" by throwing.
    unstable_rethrow(error);
    // A session that has ended is answered with a cookie deletion, which Next refuses during a page render.
    const ended = error instanceof Error && error.message.startsWith("Cookies can only be modified");
    return ended ? "/sign-in" : UNREADABLE;
  }
}

export async function requireViewer(): Promise<Viewer> {
  const result = await check();
  if (typeof result === "string") redirect(result);
  return result;
}

// "unreadable" is told apart from nobody, so an auth outage isn't taken for a sign-out.
export async function getViewer(): Promise<Viewer | "unreadable" | null> {
  const result = await check();
  if (result === UNREADABLE) return "unreadable";
  return typeof result === "string" ? null : result;
}
