import { beforeEach, expect, it, vi } from "vitest";
import { finishPart, isDue, replay, skipTour } from "@/lib/tour";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
});

it("shows each part once to someone new", () => {
  expect(isDue("me", "library", 0)).toBe(true);
  finishPart("me", "library");
  expect(isDue("me", "library", 0)).toBe(false);
  expect(isDue("me", "reading", 1)).toBe(true);
});

it("leaves someone who has studied for a while alone, even in a new browser", () => {
  expect(isDue("me", "library", 2)).toBe(true);
  expect(isDue("me", "library", 3)).toBe(false);
});

it("skipping ends every part", () => {
  skipTour("me");
  expect(isDue("me", "library", 0)).toBe(false);
  expect(isDue("me", "profile", 0)).toBe(false);
});

it("replays every part once, however long someone has studied", () => {
  skipTour("me");
  replay("me");
  expect(isDue("me", "reading", 40)).toBe(true);
  finishPart("me", "reading");
  expect(isDue("me", "reading", 40)).toBe(false);
  expect(isDue("me", "profile", 40)).toBe(true);
});

it("keeps two people on one browser apart", () => {
  skipTour("me");
  expect(isDue("you", "library", 0)).toBe(true);
});

it("starts over from a broken memory, and stays quiet when the browser keeps none", () => {
  store.set("lockin-tour:me", "{");
  expect(isDue("me", "library", 0)).toBe(true);
  store.set("lockin-tour:me", '{"seen":4}');
  expect(isDue("me", "library", 0)).toBe(true);
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("blocked");
    },
  });
  expect(isDue("me", "library", 0)).toBe(false);
  expect(() => skipTour("me")).not.toThrow();
});
