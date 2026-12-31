import "server-only";

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

export const env = {
  appUrl: () => required("NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL),
  authBaseUrl: () => required("NEON_AUTH_BASE_URL", process.env.NEON_AUTH_BASE_URL),
  authCookieSecret: () => required("NEON_AUTH_COOKIE_SECRET", process.env.NEON_AUTH_COOKIE_SECRET),
  databaseUrl: () => required("DATABASE_URL", process.env.DATABASE_URL),
  storageEndpoint: () => required("STORAGE_ENDPOINT", process.env.STORAGE_ENDPOINT),
  storageRegion: () => required("STORAGE_REGION", process.env.STORAGE_REGION),
  storageKeyId: () => required("STORAGE_KEY_ID", process.env.STORAGE_KEY_ID),
  storageSecret: () => required("STORAGE_SECRET", process.env.STORAGE_SECRET),
  allowedEmails: () => required("ALLOWED_EMAILS", process.env.ALLOWED_EMAILS),
};
