import { beforeEach, describe, expect, it, vi } from "vitest";
import { signOut } from "@/actions/auth";

const upstream = vi.hoisted(() => vi.fn());
const set = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth: { signOut: upstream } }));
const viewer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/viewer", () => ({ getViewer: viewer }));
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
  viewer.mockReset();
});

const from = (owner: string) => {
  const form = new FormData();
  form.set("owner", owner);
  return form;
};

describe("signOut", () => {
  it.each([
    ["answers an error", () => upstream.mockResolvedValue({ error: { status: 502, message: "internal detail" } })],
    ["throws", () => upstream.mockRejectedValue(new Error("internal detail"))],
  ])("signs this browser out and logs one fixed line when the service %s", async (_, arrange) => {
    arrange();
    await expect(signOut(new FormData())).rejects.toThrow("redirect /sign-in");
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0]?.[0]).toBe("__Secure-neon-auth.session_token");
    expect(log.mock.calls).toEqual([["Sign-out: the auth service did not confirm it."]]);
  });

  it("logs nothing when the service confirms", async () => {
    upstream.mockResolvedValue({ error: null });
    await expect(signOut(new FormData())).rejects.toThrow("redirect /sign-in");
    expect(log).not.toHaveBeenCalled();
  });

  it("leaves another person signed in when the page was someone else's", async () => {
    viewer.mockResolvedValue({ id: "b" });
    await expect(signOut(from("a"))).rejects.toThrow("redirect /profile?problem=account");
    expect(upstream).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it.each([
    ["the page's own person", { id: "a" }],
    ["someone whose session has ended", null],
    ["someone the service can't be asked about", "unreadable"],
  ])("signs out %s", async (_, who) => {
    viewer.mockResolvedValue(who);
    upstream.mockResolvedValue({ error: null });
    await expect(signOut(from("a"))).rejects.toThrow("redirect /sign-in");
    expect(upstream).toHaveBeenCalledOnce();
  });
});
