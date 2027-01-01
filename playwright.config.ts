import { defineConfig, devices } from "@playwright/test";
import guard from "./tests/db/guard";
import { emailFor, names } from "./tests/e2e/names";

guard();

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  fullyParallel: true,
  reporter: "list",
  use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${PORT}`, screenshot: "only-on-failure" },
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: { NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`, ALLOWED_EMAILS: names.map(emailFor).join(",") },
  },
});
