import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestSchema } from "@/lib/schemas";

const id = "3f2b8c1e-5a47-4d0b-9c3e-1a2b3c4d5e6f";
const rect = { x: 0.1, y: 0.2, w: 0.3, h: 0.04 };
const note = { id, documentId: id, term: "osmosis", meaning: "", color: "yellow", page: 1, rects: [rect], createdAt: "2027-01-18T08:00:00.000Z", boxed: false };
const save = (over: object = {}) => ({ type: "saveNote", note: { ...note, ...over } });
const ok = (change: unknown, today = "2027-01-18") => requestSchema.safeParse({ owner: "u1", change, today }).success;

beforeEach(() => vi.useFakeTimers({ now: new Date("2027-01-18T12:00:00Z") }));
afterEach(() => vi.useRealTimers());

describe("requestSchema", () => {
  it("accepts each change", () => {
    expect(ok(save())).toBe(true);
    expect(ok(save({ page: null, rects: null }))).toBe(true);
    expect(ok({ ...save(), restore: { step: 4, dueOn: null } })).toBe(true);
    expect(ok(save({ term: "t".repeat(1000), meaning: "m".repeat(4000), rects: Array(50).fill(rect) }))).toBe(true);
    expect(ok({ type: "deleteNote", id, documentId: id })).toBe(true);
    expect(ok({ type: "markPage", documentId: id, page: 5000, state: null })).toBe(true);
    expect(ok({ type: "markPage", documentId: id, page: 1, state: "got_it" })).toBe(true);
    expect(ok({ type: "saveSummary", documentId: id, page: 1, body: "s".repeat(500) })).toBe(true);
    expect(ok({ type: "saveSummary", documentId: id, page: 1, body: "" })).toBe(true);
  });

  it("takes a note from before boxes as a highlight", () => {
    const old: Partial<typeof note> = { ...note };
    delete old.boxed;
    const { change } = requestSchema.parse({ owner: "u1", change: { type: "saveNote", note: old }, today: "2027-01-18" });
    expect(change).toMatchObject({ note: { boxed: false } });
    expect(ok(save({ boxed: true }))).toBe(true);
  });

  it.each([
    ["box with no place", save({ boxed: true, page: null, rects: null })],
    ["box in two parts", save({ boxed: true, rects: [rect, rect] })],
    ["rect below 0", save({ rects: [{ ...rect, x: -0.1 }] })],
    ["rect above 1", save({ rects: [{ ...rect, h: 1.1 }] })],
    ["51 rects", save({ rects: Array(51).fill(rect) })],
    ["no rects in the list", save({ rects: [] })],
    ["page without rects", save({ rects: null })],
    ["rects without page", save({ page: null })],
    ["page 0", save({ page: 0 })],
    ["blank term", save({ term: "  " })],
    ["long term", save({ term: "t".repeat(1001) })],
    ["NUL in term", save({ term: "a\u0000b" })],
    ["NUL in meaning", save({ meaning: "a\u0000b" })],
    ["long meaning", save({ meaning: "m".repeat(4001) })],
    ["bad id", save({ id: "1" })],
    ["bad createdAt", save({ createdAt: "yesterday" })],
    ["step 5", { ...save(), restore: { step: 5, dueOn: null } }],
    ["fractional page", { type: "markPage", documentId: id, page: 1.5, state: null }],
    ["long summary", { type: "saveSummary", documentId: id, page: 1, body: "s".repeat(501) }],
    ["NUL in summary", { type: "saveSummary", documentId: id, page: 1, body: "a\u0000b" }],
    ["summary of no page", { type: "saveSummary", documentId: id, page: null, body: "a" }],
    ["unknown type", { type: "dropTable", id }],
  ])("refuses %s", (_name, change) => expect(ok(change)).toBe(false));

  it("needs an owner", () => {
    const request = { change: save(), today: "2027-01-18" };
    expect(requestSchema.safeParse(request).success).toBe(false);
    expect(requestSchema.safeParse({ ...request, owner: "" }).success).toBe(false);
  });

  it("accepts today only within one day of the server's date", () => {
    expect(ok(save(), "2027-01-17")).toBe(true);
    expect(ok(save(), "2027-01-19")).toBe(true);
    expect(ok(save(), "2027-01-16")).toBe(false);
    expect(ok(save(), "2027-01-20")).toBe(false);
    expect(ok(save(), "today")).toBe(false);
  });
});
