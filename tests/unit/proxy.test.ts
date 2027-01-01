import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import proxy from "@/proxy";

// auth.ts reads these on import. Nothing leaves the machine: fetch is stubbed.
vi.hoisted(() => {
  process.env.NEON_AUTH_BASE_URL = "https://auth.invalid/auth";
  process.env.NEON_AUTH_COOKIE_SECRET = "made-up-secret-of-at-least-32-characters";
});

const TOKEN = "__Secure-neon-auth.session_token";
const live = `${TOKEN}=abc.d%2Be%3D`;
const deletion = `${TOKEN}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

const fetchStub = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetchStub);

const answer = (body: unknown, status = 200, cookie?: string) => () =>
  Promise.resolve(Response.json(body, { status, headers: cookie ? { "set-cookie": cookie } : {} }));

function visit(path: string, cookie = "", method = "GET") {
  return proxy(new NextRequest(`http://localhost:3000${path}`, { method, headers: cookie ? { cookie } : {} }));
}
const passedOn = (response: Response) => response.headers.get("x-middleware-next") === "1";
const target = (response: Response) => {
  const location = response.headers.get("location");
  return location ? location.replace("http://localhost:3000", "") : null;
};
const tokenCookies = (response: Response) => response.headers.getSetCookie().filter((cookie) => cookie.startsWith(`${TOKEN}=`));

beforeEach(() => {
  fetchStub.mockReset();
});

describe("proxy", () => {
  it("sends a visitor with no session cookie to sign-in without asking anyone", async () => {
    const response = await visit("/");
    expect(target(response)).toBe("/sign-in");
    expect(tokenCookies(response)).toEqual([]);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it.each([
    ["answers 502", answer({}, 502)],
    ["can't be reached", () => Promise.reject(new TypeError("fetch failed"))],
    ["says the session is over", answer(null, 200, deletion)],
  ])("leaves the page to decide when there is a session cookie and the service %s", async (_, service) => {
    fetchStub.mockImplementation(service);
    const response = await visit("/", live);
    expect(passedOn(response)).toBe(true);
    expect(tokenCookies(response)).toEqual([]);
  });

});
