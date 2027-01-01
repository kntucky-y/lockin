import { useSyncExternalStore } from "react";
import { localToday } from "@/lib/dates";
import type { Doc, LibraryDoc, MarkState } from "@/lib/types";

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

// What this tab read or marked, for a Library whose data is older than that. Each document has its newest page and marks.
type Carried = { lastPage?: number; readAt: string; marks: ReadonlyMap<number, { state: MarkState | null; on: string }> };
const nothing: ReadonlyMap<string, Carried> = new Map();
let carried = nothing;
const listeners = new Set<() => void>();
const saving = new Set<Promise<unknown>>();

function carry(next: ReadonlyMap<string, Carried>) {
  carried = next;
  for (const listener of listeners) listener();
}

const of = (id: string): Carried => ({ ...(carried.get(id) ?? { marks: new Map() }), readAt: new Date().toISOString() });

export const carryPage = (id: string, lastPage: number) => carry(new Map(carried).set(id, { ...of(id), lastPage }));

export function carryMark(id: string, page: number, state: MarkState | null) {
  const before = of(id);
  carry(new Map(carried).set(id, { ...before, marks: new Map(before.marks).set(page, { state, on: localToday() }) }));
}

/** Once the server has answered, whatever it said, its own data can be asked for. */
export function carryUntil(saved: Promise<unknown>) {
  saving.add(saved);
  const end = () => void saving.delete(saved);
  saved.then(end, end);
}

export const settled = () => Promise.allSettled(saving);
export const putDown = () => carry(nothing);

export const carriedNow = () => carried;
export const useCarried = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    carriedNow,
    () => nothing,
  );

/** The documents, with what this tab knows better. */
export function withCarried(docs: LibraryDoc[], carried: ReadonlyMap<string, Carried>): LibraryDoc[] {
  return docs.map((doc) => {
    const newer = carried.get(doc.id);
    if (!newer) return doc;
    const marks = new Map(doc.marks.map((mark) => [mark.page, mark]));
    for (const [page, { state, on }] of newer.marks) {
      if (!state) marks.delete(page);
      // The same answer again keeps its first day, as in the database.
      else if (marks.get(page)?.state !== state) marks.set(page, { page, state, on });
    }
    return { ...doc, lastPage: newer.lastPage ?? doc.lastPage, readAt: newer.readAt, marks: [...marks.values()].sort((a, b) => a.page - b.page) };
  });
}
