import { describe, expect, it } from "vitest";
import { isAllowed } from "@/lib/allowed";

const kent = { email: "kent@example.test", emailVerified: true };

describe("isAllowed", () => {
  it("allows a listed, verified address", () => {
    expect(isAllowed(kent, "kent@example.test")).toBe(true);
  });

  it("refuses a listed address that isn't verified", () => {
    expect(isAllowed({ ...kent, emailVerified: false }, "kent@example.test")).toBe(false);
  });

  it("refuses an address that isn't listed, even one that looks alike", () => {
    expect(isAllowed(kent, "other@example.test")).toBe(false);
    expect(isAllowed(kent, "notkent@example.test")).toBe(false);
    expect(isAllowed(kent, "kent@example.test.evil.example")).toBe(false);
  });

  it("ignores case and spaces in the list", () => {
    expect(isAllowed(kent, " other@example.test ,  KENT@Example.Test ")).toBe(true);
  });

  it("allows nobody when the list is empty", () => {
    expect(isAllowed(kent, "")).toBe(false);
    expect(isAllowed({ email: "", emailVerified: true }, " , ")).toBe(false);
  });
});
