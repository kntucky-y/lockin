import { z } from "zod";
import { MAX_MEANING, MAX_RECTS, MAX_TERM } from "@/lib/limits";
import type { MarkState, Note } from "@/lib/types";

export type NoteInput = Omit<Note, "step" | "dueOn">;
export type Change =
  | { type: "saveNote"; note: NoteInput; restore?: { step: number; dueOn: string | null } }
  | { type: "deleteNote"; id: string; documentId: string }
  | { type: "markPage"; documentId: string; page: number; state: MarkState | null };

const id = z.uuid();
const page = z.int().min(1).max(5000);
const share = z.number().min(0).max(1);
const day = z.iso.date();

// Postgres can't store a NUL, so it would answer 500 on every retry.
const text = (max: number) => z.string().max(max).refine((value) => !value.includes("\u0000"));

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
  })
  .refine((n) => (n.page === null) === (n.rects === null));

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
  ]),
  today,
});
