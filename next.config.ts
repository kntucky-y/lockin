import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/security-policy";

const policy = contentSecurityPolicy({
  isDev: process.env.NODE_ENV === "development",
  storageEndpoint: process.env.STORAGE_ENDPOINT,
  authBaseUrl: process.env.NEON_AUTH_BASE_URL,
});

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: policy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Document addresses are private, so they must not reach other sites.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
