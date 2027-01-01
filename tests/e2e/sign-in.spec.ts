import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";


test("sends a signed-out visitor from / to the sign-in page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Library" })).toHaveCount(0);
});

test("shows the Library to a listed, verified person", async ({ page }) => {
  await signInAs(page, "library");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("keeps out a listed address that isn't verified", async ({ page }) => {
  await signInAs(page, "unverified", { verified: false });
  await page.goto("/");
  await expect(page).toHaveURL("/private");
  await expect(page.getByText("Lockin is private for now.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Library" })).toHaveCount(0);
});

test("ends the session on sign out, even for a copy of the cookies", async ({ page, context }) => {
  await signInAs(page, "signout");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  const copy = await context.cookies();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");

  await context.addCookies(copy);
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("heading", { name: "Library" })).toHaveCount(0);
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
