import { z } from "zod";
import { MAX_FILE_BYTES, MAX_MEANING, MAX_QUERY, MAX_RECTS, MAX_SUMMARY, MAX_TERM } from "@/lib/limits";
import { SUBJECT_ICONS } from "@/lib/subject-icons";
import type { MarkState, Note } from "@/lib/types";

export type NoteInput = Omit<Note, "step" | "dueOn">;
export type Change =
  | { type: "saveNote"; note: NoteInput; restore?: { step: number; dueOn: string | null } }
  | { type: "deleteNote"; id: string; documentId: string }
  | { type: "markPage"; documentId: string; page: number; state: MarkState | null }
  // A blank one is deleted.
  | { type: "saveSummary"; documentId: string; page: number; body: string };

// Lower case, as Postgres writes it back: a file is found by its exact name.
const id = z.uuid().toLowerCase();
export const idSchema = id;
const page = z.int().min(1).max(5000);
const share = z.number().min(0).max(1);
const day = z.iso.date();

// Postgres can't store a NUL, so it would answer 500 on every retry.
const storable = (value: string) => !value.includes("\u0000");
const text = (max: number) => z.string().max(max).refine(storable);

const note = z
  .object({
    id,
    documentId: id,
    term: text(MAX_TERM).refine((term) => term.trim() !== ""),
    meaning: text(MAX_MEANING),
    color: z.enum(["yellow", "blue", "pink"]),
    page: page.nullable(),
    rects: z.array(z.object({ x: share, y: share, w: share, h: share })).min(1).max(MAX_RECTS).nullable(),
    createdAt: z.iso.datetime(),
    // A change queued before boxes has none.
    boxed: z.boolean().default(false),
  })
  .refine((n) => (n.page === null) === (n.rects === null))
  .refine((n) => !n.boxed || n.rects?.length === 1);

// The browser may be in another time zone, never more than a day away.
const today = day.refine((value) => Math.abs(Date.parse(value) - Date.parse(new Date().toISOString().slice(0, 10))) <= 86_400_000);

export const requestSchema: z.ZodType<{ owner: string; change: Change; today: string }> = z.object({
  owner: z.string().min(1),
  change: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("saveNote"),
      note,
      restore: z.object({ step: z.int().min(0).max(4), dueOn: day.nullable() }).optional(),
    }),
    z.object({ type: z.literal("deleteNote"), id, documentId: id }),
    z.object({ type: z.literal("markPage"), documentId: id, page, state: z.enum(["got_it", "look_again"]).nullable() }),
    z.object({ type: z.literal("saveSummary"), documentId: id, page, body: text(MAX_SUMMARY) }),
  ]),
  today,
});

// A name someone types: the limits are the database's, counted after trimming.
const label = (max: number, what: string) =>
  z
    .string()
    .trim()
    .min(1, `Type a ${what}.`)
    .max(max, `Keep the ${what} to ${max} characters or fewer.`)
    .refine(storable, `The ${what} has a character that can't be saved. Type it again.`);

const part = (max: number) => z.int("Pick a colour.").min(0, "Pick a colour.").max(max, "Pick a colour.");

const subject = {
  name: label(60, "name"),
  color: z.object({ hue: part(359), strength: part(100) }, "Pick a colour."),
  icon: z.enum(SUBJECT_ICONS, "Pick an icon."),
  // Postgres has no year 0.
  examOn: z.iso
    .date("Use a real date, or leave it empty.")
    .refine((value) => !value.startsWith("0000"), "Use a real date, or leave it empty.")
    .nullable(),
};
export const newSubjectSchema = z.object(subject);
export const subjectSchema = z.object({ id, ...subject });

const title = label(120, "title");
export const classNoteSchema = z.object({ subjectId: id, title });
export const documentSchema = z.object({ id, title: title.optional(), subjectId: id.optional(), lastPage: page.optional() });
export const uploadSchema = z.object({
  id,
  subjectId: id,
  title,
  pageCount: z.int().min(1).max(5000, "This PDF has more than 5,000 pages. Try splitting it."),
  fileSize: z.int().min(1).max(MAX_FILE_BYTES),
});

export const querySchema = z.string().trim().min(1).max(MAX_QUERY).refine(storable);
