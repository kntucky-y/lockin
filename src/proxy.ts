import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

const SESSION = "__Secure-neon-auth.session_token";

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

  return response;
}

export const config = {
  matcher: ["/((?!(?:api|_next|pdfjs)(?:/|$)|(?:favicon\\.ico|icon\\.svg|apple-icon\\.png)$).*)"],
};
