import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";
import { env } from "@/lib/env";

export const auth = createNeonAuth({
  baseUrl: env.authBaseUrl(),
  cookies: { secret: env.authCookieSecret() },
  logLevel: "error",
});
