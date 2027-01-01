import { defineConfig } from "vitest/config";

const alias = {
  "@": new URL("./src", import.meta.url).pathname,
  // The real module throws outside a React server build.
  "server-only": new URL("./node_modules/server-only/empty.js", import.meta.url).pathname,
};

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], server: { deps: { inline: ["@neon/auth"] } } } },
      { resolve: { alias }, test: { name: "db", include: ["tests/db/**/*.test.ts"], globalSetup: ["tests/db/guard.ts"], testTimeout: 20_000, hookTimeout: 30_000 } },
    ],
  },
});
