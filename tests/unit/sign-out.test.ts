import { beforeEach, describe, expect, it, vi } from "vitest";
import { signOut } from "@/actions/auth";

const upstream = vi.hoisted(() => vi.fn());
const set = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth: { signOut: upstream } }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [{ name: "__Secure-neon-auth.session_token" }, { name: "theme" }], set }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

const log = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  upstream.mockReset();
  set.mockReset();
  log.mockClear();
});

describe("signOut", () => {
  it.each([
    ["answers an error", () => upstream.mockResolvedValue({ error: { status: 502, message: "internal detail" } })],
    ["throws", () => upstream.mockRejectedValue(new Error("internal detail"))],
  ])("signs this browser out and logs one fixed line when the service %s", async (_, arrange) => {
    arrange();
    await expect(signOut()).rejects.toThrow("redirect /sign-in");
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]?.[0]).toBe("__Secure-neon-auth.session_token");
    expect(log.mock.calls).toEqual([["Sign-out: the auth service did not confirm it."]]);
  });

  it("logs nothing when the service confirms", async () => {
    upstream.mockResolvedValue({ error: null });
    await expect(signOut()).rejects.toThrow("redirect /sign-in");
    expect(log).not.toHaveBeenCalled();
  });
});
