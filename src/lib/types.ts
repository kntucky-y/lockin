import type { SubjectIcon } from "@/lib/subject-icons";

export type Color = "yellow" | "blue" | "pink";
export type MarkState = "got_it" | "look_again";
export type Rect = { x: number; y: number; w: number; h: number };
export type SubjectColor = { hue: number; strength: number };
export type Subject = { id: string; name: string; color: SubjectColor; icon: SubjectIcon; examOn: string | null };
export type Doc = { id: string; subjectId: string; title: string; isPdf: boolean; pageCount: number | null; fileSize: number | null; ready: boolean; lastPage: number; createdAt: string };
export type Note = { id: string; documentId: string; term: string; meaning: string; color: Color; page: number | null; rects: Rect[] | null; /** Drawn around a part of the page, not over words. */ boxed: boolean; step: number; dueOn: string | null; createdAt: string };
export type PageMark = { page: number; state: MarkState };
/** What a page says, in the reader's own words. */
export type Summary = { page: number; body: string };
/** A mark with the day it became what it is, where that was saved. */
export type DatedMark = PageMark & { on: string | null };
export type LastNote = Pick<Note, "term" | "meaning" | "color" | "page" | "rects" | "boxed">;
/** A document as the Library shows it. */
export type LibraryDoc = Doc & { readAt: string | null; marks: DatedMark[]; toExplain: number; noteCount: number; lastNote: LastNote | null };
export type StudyData = { doc: Doc; subject: Subject; notes: Note[]; marks: PageMark[]; summaries: Summary[] };
// Kept apart from ActionResult, whose own `fields` holds form errors.
export type UploadLink = { url: string; fields: Record<string, string> };
