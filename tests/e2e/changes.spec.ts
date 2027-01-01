import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import { localToday } from "../../src/lib/dates";
import { signInAs } from "./helpers";

const request = (owner: string, documentId: string) => ({
  owner,
  change: { type: "markPage", documentId, page: 1, state: "got_it" },
  today: localToday(),
});

test("refuses a signed-out change without redirecting", async ({ request: api, baseURL }) => {
  const response = await api.post("/api/changes", { headers: { origin: baseURL! }, data: request("nobody", randomUUID()), maxRedirects: 0 });
  expect(response.status()).toBe(401);
});

test("saves only for the signed-in owner, from the app's own origin", async ({ page, baseURL }) => {
  const { userId } = await signInAs(page, "saver");
  const sql = neon(process.env.DATABASE_URL_OWNER ?? "");
  const [subject, document] = [randomUUID(), randomUUID()];
  await sql`insert into subjects (id, owner, name, hue, strength) values (${subject}, ${userId}, 'Made-up subject', 247, 30)`;
  await sql`insert into documents (id, owner, subject_id, title) values (${document}, ${userId}, ${subject}, 'Made-up lecture')`;
  const marks = () => sql`select page from page_marks where document_id = ${document}`;
  const post = (owner: string, origin: string) =>
    page.request.post("/api/changes", { headers: { origin }, data: request(owner, document), maxRedirects: 0 });

  expect((await post(userId, "https://evil.example")).status()).toBe(403);
  expect((await post("someone-else", baseURL!)).status()).toBe(401);
  expect(await marks()).toHaveLength(0);

  // Sent by the page itself, so the Origin header is the browser's own.
  await page.goto("/");
  const status = await page.evaluate(
    async (data) => (await fetch("/api/changes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) })).status,
    request(userId, document),
  );
  expect(status).toBe(204);
  expect(await marks()).toHaveLength(1);
});
