import type { LibraryDoc, Subject } from "@/lib/types";

/** The pages of a subject's PDFs. */
export function tally(docs: LibraryDoc[], today: string): { total: number; left: number; doneToday: number; lookAgain: number } {
  const pdfs = docs.filter((doc) => doc.isPdf && doc.ready);
  const marks = pdfs.flatMap((doc) => doc.marks);
  const got = marks.filter((mark) => mark.state === "got_it");
  const total = pdfs.reduce((sum, doc) => sum + (doc.pageCount ?? 0), 0);
  return { total, left: total - got.length, doneToday: got.filter((mark) => mark.on === today).length, lookAgain: marks.length - got.length };
}

// Both come from the database in one form, so they sort as text.
const latest = (docs: LibraryDoc[], when: (doc: LibraryDoc) => string | null) =>
  docs.reduce<LibraryDoc | undefined>((last, doc) => ((when(doc) ?? "") > ((last && when(last)) ?? "") ? doc : last), undefined);

/** The document to go on with: the one read last, or else the newest. */
export function pickUp(docs: LibraryDoc[]): LibraryDoc | undefined {
  const ready = docs.filter((doc) => doc.ready);
  return latest(ready, (doc) => doc.readAt) ?? latest(ready, (doc) => doc.createdAt);
}

/** The subject read last, or else the first. */
export function subjectToOpen(subjects: Subject[], docs: LibraryDoc[]): string | undefined {
  return latest(docs, (doc) => doc.readAt)?.subjectId ?? subjects[0]?.id;
}
