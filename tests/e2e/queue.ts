import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import type { Page } from "@playwright/test";
import { signInAs } from "./helpers";
import type { Name } from "./names";

export const sql = () => neon(process.env.DATABASE_URL_OWNER ?? "");

// A signed-in person with one class note, on the Library.
export async function setup(page: Page, name: Name) {
  const { userId } = await signInAs(page, name);
  const db = sql();
  const [subject] = await db`insert into subjects (owner, name, hue, strength) values (${userId}, 'First', 247, 30) returning id`;
  const [doc] = await db`insert into documents (owner, subject_id, title) values (${userId}, ${subject!.id}, 'Alpha') returning id`;
  await page.goto("/");
  return { userId, documentId: String(doc!.id) };
}

let sequence = 0;

// Nothing in the app queues a change yet, so a test puts one where the app will look.
export async function queue(page: Page, userId: string, change: object) {
  const key = `lockin:${userId}:${String(++sequence).padStart(15, "0")}-test`;
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [key, JSON.stringify({ change })]);
}

export const note = (documentId: string, term: string, meaning = "") => ({
  type: "saveNote",
  note: { id: randomUUID(), documentId, term, meaning, color: "yellow", page: null, rects: null, createdAt: new Date().toISOString() },
});

// The terms still queued in this browser for one person.
export const queued = (page: Page, userId: string) =>
  page.evaluate(
    (prefix) =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith(prefix))
        .sort()
        .map((key) => {
          const { change } = JSON.parse(localStorage.getItem(key)!);
          return String(change.note?.term ?? change.type);
        }),
    `lockin:${userId}:`,
  );

export const saved = async (userId: string) => (await sql()`select term from notes where owner = ${userId} order by term`).map((row) => String(row.term));

export const online = (page: Page) => page.evaluate(() => void window.dispatchEvent(new Event("online")));
