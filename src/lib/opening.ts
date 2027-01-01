import type { Doc } from "@/lib/types";

// What a document's waiting screen can already show. Filled only in the browser, by screens that have shown the document.
const seen = new Map<string, Pick<Doc, "isPdf" | "subjectId">>();

export function remember({ id, isPdf, subjectId }: Pick<Doc, "id" | "isPdf" | "subjectId">) {
  seen.set(id, { isPdf, subjectId });
}

export const recall = (id: string) => seen.get(id);
