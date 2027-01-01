import { auth } from "@/lib/auth";

// Only an early redirect. Pages, actions and routes check the viewer themselves.
export default auth.middleware({ loginUrl: "/sign-in", publicRoutes: ["/sign-in", "/private"] });

export const config = {
  matcher: ["/((?!(?:api|_next|pdfjs)(?:/|$)|(?:favicon\\.ico|icon\\.svg|apple-icon\\.png)$).*)"],
};
