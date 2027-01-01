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

const some = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** Where a document stands, in a line of its own, and what is left of it. */
export function progress({ isPdf, pageCount, lastPage, readAt, marks, noteCount, toExplain }: LibraryDoc): { state: string; left: string } {
  const explain = toExplain ? `${toExplain} to explain` : "";
  if (!isPdf) return { state: noteCount ? some(noteCount, "keyword") : "No keywords yet", left: explain || (noteCount ? "All explained" : "") };
  const total = pageCount ?? 0;
  const again = marks.filter((mark) => mark.state === "look_again").length;
  const left = total - marks.length + again;
  const at = again ? `${again} to look at again` : !left ? some(total, "page") : marks.length || readAt ? `On page ${lastPage}` : "Not started";
  return { state: explain ? `${at}, ${explain}` : at, left: left ? `${some(left, "page")} left` : "All read" };
}

export function contents(docs: LibraryDoc[]): string {
  const pdfs = docs.filter((doc) => doc.isPdf).length;
  const notes = docs.length - pdfs;
  return [pdfs && some(pdfs, "PDF"), notes && some(notes, "class note")].filter(Boolean).join(", ");
}

const touched = ({ readAt, createdAt }: LibraryDoc) => (readAt && readAt > createdAt ? readAt : createdAt);

/** What was read or added last comes first. */
export const latestFirst = (docs: LibraryDoc[]): LibraryDoc[] => docs.toSorted((a, b) => (touched(a) === touched(b) ? 0 : touched(a) > touched(b) ? -1 : 1));
