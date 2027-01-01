import { beforeEach, expect, it, test, vi } from "vitest";
import { clock, currentSession, endSession, finished, startSession, summary, type FocusSession } from "@/lib/focus-session";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) });
});

const session: FocusSession = { documentId: "doc", minutes: 25, endsAt: 10_000, got: [1, 2], explained: ["a"] };

test.each([
  [1_500_000, "25:00"],
  [1_499_000, "24:59"],
  [1_498_001, "24:59"],
  [61_000, "1:01"],
  [1, "0:01"],
  [0, "0:00"],
  [-5000, "0:00"],
])("%i ms left reads %s", (left, words) => {
  expect(clock(left)).toBe(words);
});

it("counts only what is new since the start", () => {
  // Page 2 was unmarked and marked again, and page 1 is no longer got.
  expect(finished(session, [2, 3, 4], ["a", "b"])).toEqual({ pages: 2, notes: 1 });
  expect(finished(session, [], [])).toEqual({ pages: 0, notes: 0 });
});

test.each([
  [25, 6, 4, "25 minutes. 6 pages got it, 4 notes explained."],
  [1, 1, 1, "1 minute. 1 page got it, 1 note explained."],
  [12, 0, 2, "12 minutes. 2 notes explained."],
  [0, 3, 0, "Less than a minute. 3 pages got it."],
  [25, 0, 0, "25 minutes. No pages marked this time."],
])("after %i minutes, %i pages and %i notes", (minutes, pages, notes, words) => {
  expect(summary(minutes, { pages, notes })).toBe(words);
});

it("comes back until its time is over, and is then forgotten", () => {
  startSession("me", session);
  expect(currentSession("me", "doc", 9999)).toEqual(session);
  expect(currentSession("me", "doc", 10_000)).toBeNull();
  expect(store.size).toBe(0);
});

it("belongs to one document of one person", () => {
  startSession("me", session);
  expect(currentSession("me", "other", 0)).toBeNull();
  expect(currentSession("you", "doc", 0)).toBeNull();
  expect(currentSession("me", "doc", 0)).toEqual(session);
  endSession("me");
  expect(currentSession("me", "doc", 0)).toBeNull();
});

test.each(["", "{", "null", "[]", '{"documentId":"doc"}', '{"documentId":"doc","minutes":7,"endsAt":10000,"got":[],"explained":[]}', '{"documentId":"doc","minutes":25,"endsAt":"soon","got":[],"explained":[]}'])("ignores what it didn't write: %s", (text) => {
  store.set("lockin-focus:me", text);
  expect(currentSession("me", "doc", 0)).toBeNull();
});

it("does without a browser that keeps nothing", () => {
  const refuse = () => {
    throw new Error("blocked");
  };
  vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse, removeItem: refuse });
  expect(() => startSession("me", session)).not.toThrow();
  expect(currentSession("me", "doc", 0)).toBeNull();
  expect(() => endSession("me")).not.toThrow();
});
