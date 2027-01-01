import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { emailFor, names, type Name } from "./names";

export async function signInAs(page: Page, name: Name, { verified = true, tour = false } = {}): Promise<{ userId: string }> {
  const email = emailFor(name);
  const url = process.env.DATABASE_URL_OWNER;
  // This deletes a user, so it refuses anything but a test run against this machine.
  const appUrl = new URL(test.info().project.use.baseURL ?? "");
  if (process.env.LOCKIN_TEST !== "yes" || appUrl.hostname !== "localhost" || !url) {
    throw new Error("signInAs runs only in a LOCKIN_TEST=yes run against localhost.");
  }
  if (!names.includes(name) || !email.endsWith("@example.test")) throw new Error("signInAs only touches the names in names.ts.");

  const sql = neon(url);
  await sql`delete from study_days where owner in (select id::text from neon_auth."user" where email = ${email})`;
  await sql`delete from subjects where owner in (select id::text from neon_auth."user" where email = ${email})`;
  await sql`delete from neon_auth."user" where email = ${email}`;

  const password = randomUUID();
  // The unverified case also asks to be verified, which the service must ignore.
  const signUp = await page.request.post("/api/auth/sign-up/email", {
    data: { email, password, name, ...(!verified && { emailVerified: true }) },
  });
  expect(signUp.status()).toBe(200);

  if (verified) await sql`update neon_auth."user" set "emailVerified" = true where email = ${email}`;
  // Signing in again replaces the session cookie, which remembers the old value for 5 minutes.
  const signIn = await page.request.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(signIn.status()).toBe(200);

  const rows = await sql`select id::text as id, "emailVerified" as verified from neon_auth."user" where email = ${email}`;
  expect(rows[0]?.verified).toBe(verified);
  const userId = String(rows[0]?.id);
  // Every test starts as someone new, so the tour would cover the screen in all of them.
  if (!tour) {
    await page.context().addInitScript((key) => {
      try {
        localStorage.setItem(key, '{"seen":["welcome","library","reading","profile"]}');
      } catch {
        // A test that blocks storage gets no tour either.
      }
    }, `lockin-tour:${userId}`);
  }
  return { userId };
}
