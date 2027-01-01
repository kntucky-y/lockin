import { expect, test, type Page, type Route } from "@playwright/test";
import { signInAs } from "./helpers";
import { note, queue, queued, saved, setup } from "./queue";

const signOut = (page: Page) => page.getByRole("button", { name: "Sign out", exact: true });
const dialog = (page: Page, title: string) => page.getByRole("dialog", { name: title });

// On the profile, with changes queued that nothing has tried to send yet.
async function waiting(page: Page, name: Parameters<typeof setup>[1], terms: string[]) {
  const person = await setup(page, name);
  await page.goto("/profile");
  await expect(signOut(page)).toBeVisible();
  for (const term of terms) await queue(page, person.userId, note(person.documentId, term));
  await queue(page, "someone-else", note(person.documentId, "not mine"));
  return person;
}

const failing = (page: Page) => page.route("**/api/changes", (route) => route.fulfill({ status: 500 }));

test("signs out at once with nothing waiting, leaving another person's changes", async ({ page }) => {
  await waiting(page, "outclean", []);
  await signOut(page).click();
  await expect(page).toHaveURL("/sign-in");
  expect(await queued(page, "someone-else")).toEqual(["not mine"]);
});

// Without JavaScript the loading screen is never swapped out, so what can be held is the form itself.
test("renders a sign-out form that posts without JavaScript", async ({ page }) => {
  await signInAs(page, "outnojs");
  const html = await (await page.request.get("/profile")).text();
  expect(html).toMatch(/<form[^>]*method="POST"[^>]*><input type="hidden" name="\$ACTION_ID_/);
});

const TAKEN = "Someone else is signed in on this browser now, so nothing was signed out.";

for (const terms of [["first's"], []]) {
  test(`signs nobody out from a tab left on another person, with ${terms.length} waiting`, async ({ page, context }) => {
    const first = await waiting(page, terms.length ? "stalefrom" : "cleanfrom", terms);
    const other = await context.newPage();
    const second = await setup(other, terms.length ? "staleto" : "cleanto");

    // This tab still shows the first person.
    await signOut(page).click();
    if (terms.length) await dialog(page, "1 change isn't saved yet").getByRole("button", { name: "Sign out anyway" }).click();
    await expect(page.getByRole("alert").filter({ hasText: TAKEN })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(signOut(page)).toBeEnabled();
    expect(await queued(page, first.userId)).toEqual(terms);
    await other.reload();
    await expect(other).toHaveURL("/");
    expect(second.userId).not.toBe(first.userId);
  });
}

test("sends what is waiting, then signs out", async ({ page }) => {
  const { userId } = await waiting(page, "outsends", ["osmosis"]);
  const held: Route[] = [];
  await page.route("**/api/changes", (route) => void held.push(route));
  await signOut(page).click();
  await expect(signOut(page)).toHaveAttribute("aria-busy", "true");
  await expect.poll(() => held.length).toBe(1);
  await held[0]!.continue();
  await expect(page).toHaveURL("/sign-in");
  expect(await saved(userId)).toEqual(["osmosis"]);
  expect(await queued(page, userId)).toEqual([]);
  expect(await queued(page, "someone-else")).toEqual(["not mine"]);
});

test("asks before deleting what can't be sent, and stays on Stay", async ({ page }) => {
  const { userId } = await waiting(page, "outstay", ["osmosis", "diffusion", "mitosis"]);
  // Never answered, so only the time limit can end the wait.
  await page.route("**/api/changes", () => {});
  await signOut(page).click();
  const asked = dialog(page, "3 changes aren't saved yet");
  await expect(asked).toBeVisible({ timeout: 15_000 });
  await expect(asked).toContainText("Signing out deletes them from this browser.");
  await asked.getByRole("button", { name: "Stay" }).click();
  await expect(asked).toBeHidden();
  await expect(signOut(page)).toBeFocused();
  await expect(signOut(page)).toBeEnabled();
  await expect(page).toHaveURL("/profile");
  expect(await queued(page, userId)).toEqual(["osmosis", "diffusion", "mitosis"]);
});

test("deletes only this person's changes on Sign out anyway", async ({ page }) => {
  const { userId } = await waiting(page, "outanyway", ["osmosis"]);
  await failing(page);
  await signOut(page).click();
  const asked = dialog(page, "1 change isn't saved yet");
  await expect(asked).toContainText("Signing out deletes it from this browser.");
  await asked.getByRole("button", { name: "Sign out anyway" }).click();
  await expect(page).toHaveURL("/sign-in");
  expect(await queued(page, userId)).toEqual([]);
  expect(await queued(page, "someone-else")).toEqual(["not mine"]);
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
});

test("loses nothing when signing out offline", async ({ page, context }) => {
  const { userId } = await waiting(page, "outoffline", ["osmosis"]);
  await context.setOffline(true);
  await signOut(page).click();
  const asked = dialog(page, "1 change isn't saved yet");
  await asked.getByRole("button", { name: "Sign out anyway" }).click();
  await expect(asked.getByRole("alert")).toHaveText("Couldn't sign out. Your changes are still here. Check your connection and try again.");
  expect(await queued(page, userId)).toEqual(["osmosis"]);
  await context.setOffline(false);
  await asked.getByRole("button", { name: "Stay" }).click();
  await expect(asked).toBeHidden();
  await expect(page.getByText("Couldn't sign out.")).toHaveCount(0);
  await expect(page).toHaveURL("/profile");
});
