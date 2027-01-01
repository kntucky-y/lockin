import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

const SESSION = "__Secure-neon-auth.session_token";
const CACHE = "__Secure-neon-auth.local.session_data";
const DAY = 24 * 60 * 60;

test("sends a signed-out visitor from / to the sign-in page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New subject" })).toHaveCount(0);
});

test("asks search engines to leave it out", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("shows its icons to someone signed out", async ({ page }) => {
  await page.goto("/sign-in");
  for (const [rel, type] of [["icon", "image/svg+xml"], ["apple-touch-icon", "image/png"]]) {
    const href = await page.locator(`link[rel="${rel}"]`).getAttribute("href", { timeout: 5000 });
    // A redirect to the sign-in page would also end in a 200.
    const response = await page.request.get(href ?? "", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe(type);
  }
});

test("shows the Library to a listed, verified person", async ({ page }) => {
  await signInAs(page, "library");
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New subject" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("keeps out a listed address that isn't verified", async ({ page }) => {
  await signInAs(page, "unverified", { verified: false });
  await page.goto("/");
  await expect(page).toHaveURL("/private");
  await expect(page.getByText("Lockin is private for now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "New subject" })).toHaveCount(0);
});

test("ends the session on sign out, even for a copy of the cookies", async ({ page, context }) => {
  await signInAs(page, "signout");
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New subject" })).toBeVisible();
  const copy = await context.cookies();

  await page.getByRole("link", { name: /^Profile/ }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");

  await context.addCookies(copy);
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("button", { name: "New subject" })).toHaveCount(0);
});

test("starts Google sign-in, and says so plainly when it doesn't finish", async ({ page }) => {
  // Google itself is never reached: the visit there is caught and answered here.
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => route.fulfill({ contentType: "text/html", body: "<p>Left the app</p>" }),
  );
  await page.goto("/sign-in?problem=google");
  await expect(page.getByRole("alert").filter({ hasText: "Google sign-in didn't finish. Try again." })).toBeVisible();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Left the app")).toBeVisible();
});

test("keeps someone who opens the app daily signed in", async ({ page, context }) => {
  await signInAs(page, "daily");
  const sql = neon(process.env.DATABASE_URL_OWNER ?? "");
  const session = async () => (await context.cookies()).find((cookie) => cookie.name === SESSION);
  const issued = await session();
  expect((issued?.expires ?? 0) - Date.now() / 1000).toBeGreaterThan(6.9 * DAY);

  // The cookie is the token and its signature. Sign-up left a second session, which isn't this one.
  const token = decodeURIComponent(issued?.value ?? "").split(".")[0];

  // Days later: the session and its cookie are close to their end, and the 5 minute cache is gone.
  await sql`update neon_auth.session set "expiresAt" = now() + interval '1 day' where token = ${token}`;
  await context.addCookies([{ ...issued!, expires: Math.floor(Date.now() / 1000) + 3600 }]);
  await context.clearCookies({ name: CACHE });

  await page.goto("/");
  await expect(page.getByRole("button", { name: "New subject" })).toBeVisible();
  const rows = await sql`select "expiresAt" > now() + interval '6 days' as extended from neon_auth.session where token = ${token}`;
  expect(rows[0]?.extended).toBe(true);
  expect(((await session())?.expires ?? 0) - Date.now() / 1000).toBeGreaterThan(6.9 * DAY);
});

test("shows a plain sign-in page when the session was ended elsewhere", async ({ page }) => {
  const { userId } = await signInAs(page, "revoked");
  await neon(process.env.DATABASE_URL_OWNER ?? "")`delete from neon_auth.session where "userId" = ${userId}`;
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveCount(0);
});

test("says which part of signing in failed", async ({ page }) => {
  const alert = page.getByRole("alert").filter({ hasText: /./ });
  await page.goto("/sign-in?problem=session");
  await expect(alert).toHaveText("Lockin couldn't check your sign-in. Try again.");
  await page.goto("/sign-in?neon_auth_session_verifier=made-up");
  await expect(alert).toHaveText("Google sign-in didn't finish. Try again.");
});
