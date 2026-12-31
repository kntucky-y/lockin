import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/lib/security-policy";

const directives = (policy: string) =>
  Object.fromEntries(policy.split("; ").map((part) => [part.split(" ")[0]!, part.split(" ").slice(1)]));

describe("contentSecurityPolicy", () => {
  it("adds only the origin of each address, where it is needed", () => {
    const policy = contentSecurityPolicy({
      isDev: false,
      storageEndpoint: "https://files.example/bucket/path?x=1",
      authBaseUrl: "https://auth.example/neondb/auth",
    });
    const found = directives(policy);
    expect(found["connect-src"]).toEqual(["'self'", "https://files.example"]);
    expect(found["form-action"]).toEqual(["'self'", "https://auth.example", "https://accounts.google.com"]);
    expect(policy.match(/files\.example|auth\.example/g)).toHaveLength(2);
  });

  it("adds nothing for a missing address", () => {
    const policy = contentSecurityPolicy({ isDev: false, storageEndpoint: "", authBaseUrl: undefined });
    const found = directives(policy);
    expect(found["connect-src"]).toEqual(["'self'"]);
    expect(found["form-action"]).toEqual(["'self'", "https://accounts.google.com"]);
    expect(policy).not.toMatch(/ {2}| ;|undefined|null/);
  });

  it("lets PDF.js run its wasm and worker", () => {
    const found = directives(contentSecurityPolicy({ isDev: false }));
    expect(found["script-src"]).toContain("'wasm-unsafe-eval'");
    expect(found["worker-src"]).toEqual(["'self'", "blob:"]);
    expect(found["img-src"]).toEqual(["'self'", "data:", "blob:"]);
  });

  it("allows eval and the reload socket only in development", () => {
    const production = directives(contentSecurityPolicy({ isDev: false }));
    const development = directives(contentSecurityPolicy({ isDev: true }));
    expect(production["script-src"]).not.toContain("'unsafe-eval'");
    expect(production["connect-src"]).not.toContain("ws:");
    expect(development["script-src"]).toContain("'unsafe-eval'");
    expect(development["connect-src"]).toContain("ws:");
  });
});
