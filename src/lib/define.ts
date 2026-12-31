import { MAX_MEANING } from "@/lib/limits";

export function isLookupWord(word: string): boolean {
  return /^[\p{L}\p{M}'’-]{1,40}$/u.test(word) && /\p{L}/u.test(word);
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;

export function parseDefinition(body: unknown): { meaning: string; url: string } | null {
  const entries = list(body);
  const meaning = entries
    .flatMap((entry) => list(field(entry, "meanings")))
    .flatMap((m) => list(field(m, "definitions")))
    .map((d) => field(d, "definition"))
    // The note schema refuses a NUL, so a meaning holding one could never save.
    .map((d) => (typeof d === "string" ? d.replaceAll("\u0000", "") : ""))
    .find((d) => d.trim() !== "");
  const url = entries
    .flatMap((entry) => list(field(entry, "sourceUrls")))
    .find((u): u is string => typeof u === "string" && u.startsWith("https://"));
  // No link, no meaning: the credit is required.
  if (!meaning || !url) return null;
  return { meaning: meaning.slice(0, MAX_MEANING).replace(/[\uD800-\uDBFF]$/, ""), url };
}
