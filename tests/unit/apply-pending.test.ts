import { describe, expect, it } from "vitest";
import { applyPending } from "@/lib/apply-pending";
import type { Change, NoteInput } from "@/lib/schemas";
import type { Note, StudyData } from "@/lib/types";

const input = (id: string, over: Partial<NoteInput> = {}): NoteInput => ({
  id, documentId: "d1", term: id, meaning: "", color: "yellow", page: null, rects: null, createdAt: "2027-01-10T00:00:00.000Z", boxed: false, ...over,
});
const saved = (id: string, over: Partial<Note> = {}): Note => ({ ...input(id), step: 0, dueOn: null, ...over });
const at = (page: number, y: number) => ({ page, rects: [{ x: 0.1, y, w: 0.2, h: 0.02 }] });
const data: StudyData = {
  doc: { id: "d1", subjectId: "s", title: "t", isPdf: true, pageCount: 3, fileSize: 1, ready: true, lastPage: 1, createdAt: "2027-01-01T00:00:00.000Z" },
  subject: { id: "s", name: "Bio", color: { hue: 247, strength: 30 }, icon: "book-open", examOn: null },
  notes: [saved("low", at(1, 0.8)), saved("p2", at(2, 0.1)), saved("word", { meaning: "old", step: 2, dueOn: "2027-01-20" })],
  marks: [{ page: 2, state: "got_it" }],
  summaries: [{ page: 2, body: "old words" }],
};
const save = (note: NoteInput, restore?: { step: number; dueOn: string | null }): Change => ({ type: "saveNote", note, restore });

describe("applyPending", () => {
  it("shows waiting text over saved text and keeps step and due date", () => {
    const out = applyPending(data, [save(input("word", { meaning: "newer", createdAt: "2027-01-15T00:00:00.000Z" }))]);
    expect(out.notes.find((n) => n.id === "word")).toEqual(saved("word", { meaning: "newer", step: 2, dueOn: "2027-01-20" }));
  });

  it("takes step and due date from restore", () => {
    const out = applyPending(data, [save(input("word"), { step: 4, dueOn: null })]);
    expect(out.notes.find((n) => n.id === "word")).toMatchObject({ step: 4, dueOn: null });
  });

  it("puts new notes in place: page, top to bottom, then keywords by time", () => {
    const out = applyPending(data, [
      save(input("late", { createdAt: "2027-01-12T00:00:00.000Z" })),
      save(input("top", at(1, 0.1))),
      save(input("early", { createdAt: "2027-01-09T00:00:00.000Z" })),
    ]);
    expect(out.notes.map((n) => n.id)).toEqual(["top", "low", "p2", "early", "word", "late"]);
    expect(out.notes[0]).toMatchObject({ step: 0, dueOn: null });
  });

  it("hides a deleted note and applies marks", () => {
    const out = applyPending(data, [
      { type: "deleteNote", id: "low", documentId: "d1" },
      { type: "markPage", documentId: "d1", page: 2, state: null },
      { type: "markPage", documentId: "d1", page: 1, state: "look_again" },
    ]);
    expect(out.notes.map((n) => n.id)).toEqual(["p2", "word"]);
    expect(out.marks).toEqual([{ page: 1, state: "look_again" }]);
  });

  it("keeps a box a box when a change from before boxes is waiting, and takes that one as a highlight when it is new", () => {
    const old: Partial<NoteInput> = input("figure", at(1, 0.2));
    delete old.boxed;
    const boxed = { ...data, notes: [saved("figure", { ...at(1, 0.2), boxed: true })] };
    expect(applyPending(boxed, [save(old as NoteInput)]).notes[0]).toMatchObject({ boxed: true });
    expect(applyPending({ ...data, notes: [] }, [save(old as NoteInput)]).notes[0]).toMatchObject({ boxed: false });
    expect(applyPending({ ...data, notes: [] }, [save(input("figure", { ...at(1, 0.2), boxed: true }))]).notes[0]).toMatchObject({ boxed: true });
  });

  it("puts waiting summaries in page order, and takes a blank one away", () => {
    const words = (page: number, body: string): Change => ({ type: "saveSummary", documentId: "d1", page, body });
    expect(applyPending(data, [words(3, "last"), words(1, "first"), words(2, "new words")]).summaries).toEqual([
      { page: 1, body: "first" },
      { page: 2, body: "new words" },
      { page: 3, body: "last" },
    ]);
    const out = applyPending(data, [words(2, " \n")]);
    expect(out.summaries).toEqual([]);
    expect(out.marks).toEqual(data.marks);
  });

  it("ignores other documents and never changes its input", () => {
    const before = structuredClone(data);
    const out = applyPending(data, [save(input("x", { documentId: "d2" })), { type: "markPage", documentId: "d2", page: 2, state: null }, { type: "saveSummary", documentId: "d2", page: 2, body: "" }]);
    applyPending(data, [save(input("new"))]);
    expect(out).toEqual(data);
    expect(data).toEqual(before);
  });
});
