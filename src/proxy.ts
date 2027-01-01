import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

const SESSION = "__Secure-neon-auth.session_token";
// What the auth service gives a session cookie at sign-in.
const SESSION_SECONDS = 7 * 24 * 60 * 60;

// The package reads "couldn't check" as "signed out", so it only gets the last word without a session cookie.
const guard = auth.middleware({ loginUrl: "/sign-in", publicRoutes: ["/private"] });

// Only an early redirect. Pages, actions and routes check the viewer themselves.
export default async function proxy(request: NextRequest) {
  const response = await guard(request);
  const token = request.cookies.get(SESSION)?.value;
  const setsToken = response.headers.getSetCookie().filter((cookie) => cookie.startsWith(`${SESSION}=`));

  // Back from Google: the only good ending is a redirect that hands out a session.
  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== "/sign-in" && searchParams.has("neon_auth_session_verifier")) {
    const signedIn = response.headers.has("location") && setsToken.some((cookie) => !cookie.startsWith(`${SESSION}=;`));
    return signedIn ? response : NextResponse.redirect(new URL("/sign-in?problem=google", request.url));
  }

  if (!token) return response;
  if (response.headers.has("location")) return NextResponse.next();

  // The service extends a session in use but the package drops the new cookie, so renew it here.
  // Never on a POST, which may be signing out, and never over a cookie the response already sets.
  if (request.method === "GET" && setsToken.length === 0) {
    response.headers.append(
      "Set-Cookie",
      `${SESSION}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`,
    );
  }
  return response;
}

export const config = {
  matcher: ["/((?!(?:api|_next|pdfjs)(?:/|$)|(?:favicon\\.ico|icon\\.svg|apple-icon\\.png)$).*)"],
};
