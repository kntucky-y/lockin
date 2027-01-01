import type { Doc } from "@/lib/types";

// What a document's waiting screen can already show. Filled only in the browser, by screens that have shown the document.
const seen = new Map<string, Pick<Doc, "isPdf" | "subjectId">>();

export function remember({ id, isPdf, subjectId }: Pick<Doc, "id" | "isPdf" | "subjectId">) {
  seen.set(id, { isPdf, subjectId });
}

export const recall = (id: string) => seen.get(id);

// The PDF whose waiting screen is up. What replaces that screen has the same panes, so they stay instead of rising again.
let waiting: string | null = null;

export function wait(id: string) {
  waiting = id;
  return () => void (waiting = null);
}

export const isWaiting = (id: string) => waiting === id;
