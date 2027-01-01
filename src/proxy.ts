import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

const SESSION = "__Secure-neon-auth.session_token";

// The package reads "couldn't check" as "signed out", so it only gets the last word without a session cookie.
const guard = auth.middleware({ loginUrl: "/sign-in", publicRoutes: ["/private"] });

// Only an early redirect. Pages, actions and routes check the viewer themselves.
export default async function proxy(request: NextRequest) {
  const response = await guard(request);
  const token = request.cookies.get(SESSION)?.value;

  if (!token) return response;
  if (response.headers.has("location")) return NextResponse.next();

  return response;
}

export const config = {
  matcher: ["/((?!(?:api|_next|pdfjs)(?:/|$)|(?:favicon\\.ico|icon\\.svg|apple-icon\\.png)$).*)"],
};
