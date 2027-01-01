import { beforeEach, describe, expect, it, vi } from "vitest";
import { getViewer, requireViewer } from "@/lib/viewer";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth: { getSession } }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
  unstable_rethrow: () => {},
}));

const user = { id: "user-1", name: "Made-up Person", email: "kent@example.test", emailVerified: true };
const session = (patch: Partial<typeof user> = {}) => ({ data: { user: { ...user, ...patch }, session: {} }, error: null });

beforeEach(() => {
  vi.stubEnv("ALLOWED_EMAILS", "kent@example.test");
  getSession.mockReset();
});

describe("viewer", () => {
  it("gives a listed, verified person their id and name, and nothing else", async () => {
    getSession.mockResolvedValue(session());
    expect(await getViewer()).toEqual({ id: "user-1", name: "Made-up Person" });
    expect(await requireViewer()).toEqual({ id: "user-1", name: "Made-up Person" });
  });

  it("gives an empty name when the sign-in has none", async () => {
    getSession.mockResolvedValue(session({ name: null as unknown as string }));
    expect(await getViewer()).toEqual({ id: "user-1", name: "" });
  });

  it("asks the auth service itself, not the cached cookie", async () => {
    getSession.mockResolvedValue(session());
    await getViewer();
    expect(getSession).toHaveBeenCalledWith({ query: { disableCookieCache: "true", disableRefresh: "true" } });
  });

  it.each([
    ["nobody is signed in", () => getSession.mockResolvedValue({ data: null, error: null }), "/sign-in"],
    ["the address isn't listed", () => getSession.mockResolvedValue(session({ email: "stranger@example.test" })), "/private"],
    ["the address isn't verified", () => getSession.mockResolvedValue(session({ emailVerified: false })), "/private"],
    ["the service answers an error", () => getSession.mockResolvedValue({ data: session().data, error: { status: 502 } }), "/sign-in?problem=session"],
    ["reading the session throws", () => getSession.mockRejectedValue(new Error("internal detail")), "/sign-in?problem=session"],
    // A revoked session is answered with a cookie deletion, which a page render can't set.
    ["the session was ended elsewhere", () => getSession.mockRejectedValue(new Error("Cookies can only be modified in a Server Action or Route Handler.")), "/sign-in"],
  ])("lets nobody in when %s", async (_, arrange, to) => {
    arrange();
    expect(await getViewer()).toBe(to === "/sign-in?problem=session" ? "unreadable" : null);
    await expect(requireViewer()).rejects.toHaveProperty("message", `redirect ${to}`);
  });
});
