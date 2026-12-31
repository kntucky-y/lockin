import { describe, expect, it } from "vitest";
import { isLookupWord, parseDefinition } from "@/lib/define";

const url = "https://en.wiktionary.org/wiki/blorp";
const entry = (definition: unknown, sourceUrls: unknown = [url]) => ({ meanings: [{ definitions: [{ definition }] }], sourceUrls });

describe("parseDefinition", () => {
  it("takes the first non-empty definition and the first https source", () => {
    const body = [entry("  ", ["http://example.test/a"]), entry("A made-up sound.", [url]), entry("Another.", ["https://example.test/b"])];
    expect(parseDefinition(body)).toEqual({ meaning: "A made-up sound.", url });
  });

  it.each([
    null,
    "blorp",
    {},
    [],
    [null],
    [{ meanings: "x", sourceUrls: [url] }],
    [{ meanings: [null, { definitions: [null, {}] }], sourceUrls: [url] }],
    [entry(7)],
    [entry("No source.", null)],
    [entry("No source.", "https://example.test")],
    [entry("Plain source.", ["http://example.test", 3])],
  ])("gives null for %j", (body) => {
    expect(parseDefinition(body)).toBeNull();
  });

  it("drops NULs before choosing a definition", () => {
    const body = [entry("\u0000"), entry("A made\u0000-up sound.")];
    expect(parseDefinition(body)?.meaning).toBe("A made-up sound.");
  });

  it("cuts a long meaning at 4000 characters", () => {
    expect(parseDefinition([entry("a".repeat(4100))])?.meaning).toHaveLength(4000);
  });
});

describe("isLookupWord", () => {
  it.each(["a", "café", "cafe\u0301", "don't", "don’t", "well-being", "a".repeat(40)])("accepts %s", (word) => {
    expect(isLookupWord(word)).toBe(true);
  });

  it.each(["", "a1", "two words", "a".repeat(41), "-", "'’", "a/b", "a?x", "word\n"])("refuses %j", (word) => {
    expect(isLookupWord(word)).toBe(false);
  });
});
