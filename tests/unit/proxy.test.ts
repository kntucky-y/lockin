import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import proxy from "@/proxy";

// auth.ts reads these on import. Nothing leaves the machine: fetch is stubbed.
vi.hoisted(() => {
  process.env.NEON_AUTH_BASE_URL = "https://auth.invalid/auth";
  process.env.NEON_AUTH_COOKIE_SECRET = "made-up-secret-of-at-least-32-characters";
});

const TOKEN = "__Secure-neon-auth.session_token";
const CHALLENGE = "__Secure-neon-auth.session_challenge";
const live = `${TOKEN}=abc.d%2Be%3D`;
const renewed = `${TOKEN}=abc.d%2Be%3D; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=Lax`;
const deletion = `${TOKEN}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

const fetchStub = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetchStub);

const answer = (body: unknown, status = 200, cookie?: string) => () =>
  Promise.resolve(Response.json(body, { status, headers: cookie ? { "set-cookie": cookie } : {} }));
const date = new Date(Date.now() + 86_400_000).toISOString();
const dates = { createdAt: date, updatedAt: date };
const signedIn = answer({ session: { id: "s", expiresAt: date, ...dates }, user: { id: "u", ...dates } });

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

  it.each([
    ["the service answers 502", `${CHALLENGE}=x`, answer({}, 502)],
    ["the service gives a code nobody knows", `${CHALLENGE}=x`, answer({ code: "SOMETHING_NEW" }, 400)],
    ["the service refuses the verifier", `${CHALLENGE}=x`, answer({ code: "INVALID_SESSION_VERIFIER" }, 400)],
    ["the service answers with no session", `${CHALLENGE}=x`, answer(null)],
    ["the challenge cookie is missing", "", answer(null)],
    ["an old session cookie is still there", live, answer({}, 502)],
  ])("ends a Google return on the sign-in message when %s", async (_, cookie, service) => {
    fetchStub.mockImplementation(service);
    const response = await visit("/?neon_auth_session_verifier=v", cookie);
    expect(target(response)).toBe("/sign-in?problem=google");
  });

  it("finishes a good Google return", async () => {
    fetchStub.mockImplementation(answer(null, 200, `${TOKEN}=new.token; Path=/; Max-Age=604800`));
    fetchStub.mockImplementationOnce(answer({}, 200, `${TOKEN}=new.token; Path=/; Max-Age=604800`));
    const response = await visit("/?neon_auth_session_verifier=v", `${CHALLENGE}=x`);
    expect(target(response)).toBe("/");
    expect(tokenCookies(response)[0]).toContain(`${TOKEN}=new.token`);
  });

  it("renews the session cookie on an allowed page load, value and flags unchanged", async () => {
    fetchStub.mockImplementation(signedIn);
    const response = await visit("/", live);
    expect(passedOn(response)).toBe(true);
    expect(tokenCookies(response)).toEqual([renewed]);
  });

  it("never renews on a POST, which may be the sign-out", async () => {
    fetchStub.mockImplementation(signedIn);
    expect(tokenCookies(await visit("/", live, "POST"))).toEqual([]);
  });

  it("never renews a cookie the response is clearing", async () => {
    fetchStub.mockImplementation(answer(null, 200, deletion));
    const response = await visit("/private", live);
    expect(passedOn(response)).toBe(true);
    expect(tokenCookies(response).filter((cookie) => !cookie.includes("Max-Age=0"))).toEqual([]);
  });
});
