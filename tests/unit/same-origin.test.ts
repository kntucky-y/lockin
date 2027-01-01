import { describe, expect, it } from "vitest";
import { sameOrigin } from "@/lib/same-origin";

const from = (origin: string | null, host: string | null = "lockin.example") =>
  sameOrigin(new Request("http://internal/api/changes", { headers: { ...(origin !== null && { origin }), ...(host !== null && { host }) } }));

describe("sameOrigin", () => {
  it("accepts the Host header's own host, ignoring case", () => {
    expect(from("https://lockin.example")).toBe(true);
    expect(from("https://Lockin.Example", "LOCKIN.example")).toBe(true);
    expect(from("http://localhost:3100", "localhost:3100")).toBe(true);
  });

  it.each([
    ["a missing Origin", null],
    ["a null Origin", "null"],
    ["a malformed Origin", "lockin.example"],
    ["an empty Origin", ""],
    ["another host", "https://evil.example"],
    ["a subdomain", "https://a.lockin.example"],
    ["a longer host", "https://lockin.example.evil.example"],
    ["another port", "https://lockin.example:8443"],
  ])("refuses %s", (_name, origin) => expect(from(origin)).toBe(false));

  it("refuses a request without a Host header", () => expect(from("https://lockin.example", null)).toBe(false));
});
