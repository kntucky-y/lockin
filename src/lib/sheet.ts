import type { Note, StudyData } from "@/lib/types";

export type SheetPage = { page: number; summary: string | null; notes: Note[] };

/** What is written about each page, leaving out pages with nothing. The notes keep their order. */
export function sheetPages({ notes, summaries }: Pick<StudyData, "notes" | "summaries">): SheetPage[] {
  const pages = new Map<number, SheetPage>();
  const at = (page: number) => {
    const found = pages.get(page) ?? { page, summary: null, notes: [] };
    pages.set(page, found);
    return found;
  };
  for (const { page, body } of summaries) at(page).summary = body;
  for (const note of notes) if (note.page !== null) at(note.page).notes.push(note);
  return [...pages.values()].sort((a, b) => a.page - b.page);
}
