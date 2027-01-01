// Next.js would quietly fill a missing value from the real .env.local, so these tests want every name.
const names = [
  "NEXT_PUBLIC_APP_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_COOKIE_SECRET",
  "DATABASE_URL",
  "DATABASE_URL_OWNER",
  "STORAGE_ENDPOINT",
  "STORAGE_REGION",
  "STORAGE_KEY_ID",
  "STORAGE_SECRET",
  "ALLOWED_EMAILS",
];

export default function guard() {
  const missing = names.filter((name) => !process.env[name]);
  if (process.env.LOCKIN_TEST !== "yes" || missing.length > 0) {
    throw new Error(`Tests that touch Neon need LOCKIN_TEST=yes and every name from .env.example. Missing: ${missing.join(", ") || "none"}. Fill in .env.test.local.`);
  }
}
