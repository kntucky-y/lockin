import type { Change } from "@/lib/schemas";
import type { Note, StudyData } from "@/lib/types";

// The order getStudy uses: highlights by page then top to bottom, then keywords as typed.
export function compareNotes(a: Note, b: Note): number {
  if ((a.page === null) !== (b.page === null)) return a.page === null ? 1 : -1;
  return (
    (a.page ?? 0) - (b.page ?? 0) ||
    (a.rects?.[0]?.y ?? 0) - (b.rects?.[0]?.y ?? 0) ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt)
  );
}

export function applyPending(data: StudyData, changes: Change[]): StudyData {
  const notes = new Map(data.notes.map((note) => [note.id, note]));
  const marks = new Map(data.marks.map((mark) => [mark.page, mark.state]));
  const summaries = new Map(data.summaries.map((summary) => [summary.page, summary.body]));
  for (const change of changes) {
    if ((change.type === "saveNote" ? change.note.documentId : change.documentId) !== data.doc.id) continue;
    if (change.type === "saveNote") {
      const saved = notes.get(change.note.id);
      notes.set(change.note.id, {
        ...change.note,
        // As the server does. One queued before boxes doesn't say.
        boxed: saved?.boxed ?? change.note.boxed ?? false,
        createdAt: saved?.createdAt ?? change.note.createdAt,
        step: change.restore?.step ?? saved?.step ?? 0,
        dueOn: change.restore ? change.restore.dueOn : (saved?.dueOn ?? null),
      });
    } else if (change.type === "deleteNote") {
      notes.delete(change.id);
    } else if (change.type === "saveSummary") {
      if (change.body.trim()) summaries.set(change.page, change.body);
      else summaries.delete(change.page);
    } else if (change.state) {
      marks.set(change.page, change.state);
    } else {
      marks.delete(change.page);
    }
  }
  return {
    ...data,
    notes: [...notes.values()].sort(compareNotes),
    marks: [...marks].sort(([a], [b]) => a - b).map(([page, state]) => ({ page, state })),
    summaries: [...summaries].sort(([a], [b]) => a - b).map(([page, body]) => ({ page, body })),
  };
}
