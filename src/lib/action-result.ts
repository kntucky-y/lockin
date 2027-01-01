import type { z } from "zod";

export type ActionResult = {
  ok: boolean;
  message?: string;
  fields?: Partial<Record<string, string>>;
};

export const done: ActionResult = { ok: true };
export const failed = (message: string): ActionResult => ({ ok: false, message });

export const notDeleted = failed("Couldn't delete it. Try again.");
export const gone = failed("This was deleted. Refresh to see the latest.");

export function invalid(error: z.ZodError): ActionResult {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    fields[field] ??= issue.message;
  }
  return { ok: false, fields };
}

