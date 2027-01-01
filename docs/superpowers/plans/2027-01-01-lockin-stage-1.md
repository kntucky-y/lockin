# Lockin Stage 1 (Read and Note) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kent can sign in, import a lecture PDF, highlight and explain it, mark every page, and type class keywords, on a laptop or phone, without ever losing a note.

**Architecture:** A Next.js app reads data in server components. Subjects and documents change through server actions. Notes and page marks go through a local queue in the browser to one route, `/api/changes`. Neon holds the rows (row security per owner), the sign-in and the PDF files, which the browser reaches only through short-lived links.

**Tech Stack:** Next.js 16.5.2, React 19.3.1, TypeScript 6.0.3 strict, Tailwind 4.3.5, zod 4.6.7, Neon (`@neon/auth` 0.10.1, `@neondatabase/serverless` 1.2.2), `@aws-sdk/*` 3.1200.0, `react-pdf` 11.1.0, Vitest 5.1.2, Playwright 1.66.0.

**Spec:** `docs/superpowers/specs/2027-01-01-lockin-design.md`. Clickable reference for layout, copy and motion: `docs/final.html`.

**Not in this plan:** stage 2 (Review) and stage 3 (scanned pages) each get their own plan. In stage 1 the Review tab, "Review 6 due" and every review control stay out of the UI. The `step` and `due_on` columns exist from the start so stage 2 needs no backfill.

## Global Constraints

- Project folder: `~/Projects/Lockin`. `.nvmrc` says 24 as in SantaCircle; the Mac's Node 22.24 also satisfies every package. npm, `save-exact=true`, lockfile committed.
- The only runtime packages are `next`, `react`, `react-dom`, `server-only`, `zod`, `react-pdf`, `lucide-react`, `@neon/auth`, `@neondatabase/serverless`, `@aws-sdk/client-s3`, `@aws-sdk/s3-presigned-post`, `@aws-sdk/s3-request-presigner`. Anything else needs Kent's OK first.
- No `any`. No `@ts-ignore` or `@ts-expect-error` without a reason. Tailwind utilities and tokens only, no hex in components.
- Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code.
- Never open, print or grep `.env*` files other than `.env.example`. Scripts load them with `node --env-file`.
- Env names: `NEXT_PUBLIC_APP_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `DATABASE_URL` (limited role), `DATABASE_URL_OWNER` (migrations and tests only, never on Vercel), `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_KEY_ID`, `STORAGE_SECRET`, `ALLOWED_EMAILS`. Storage names avoid `AWS_*` because Vercel reserves those.
- Limits: 50 MB per file (`50 * 1024 * 1024`), 4 GB in total (`4 * 1024 ** 3`), term 1 to 1000 characters, meaning 0 to 4000, subject name 1 to 60, title 1 to 120, 50 rects per highlight.
- UI copy, tokens, radii, spacing and timings come from spec sections 5, 6 and 6.1, word for word. Font: Onest.
- Every screen works in light, dark, at 375px, by keyboard, and with reduced motion. Targets are 44px on phones.
- Commits: one logical change each, Conventional Commit subjects, pushed as you go, no AI attribution lines. Check the staged diff for secrets before each commit.
- Ask Kent before: creating the GitHub repository, running a migration, deploying.
- Logs never hold note text, file names, words looked up or email addresses.
- `scripts/` run with plain `node`, so they import nothing from `src/`.
- Tests that touch Neon use `.env.test.local` only. From Task 2 (db) and Task 3 (e2e), their configs refuse to start unless `LOCKIN_TEST=yes` (set only in that file) and every env name above is present, because Next.js would quietly fill a missing one from the real `.env.local`.
- In every task, write the tests first and see them fail for the expected reason before implementing.
- Every task ends with `npm run lint && npm run typecheck && npm test` passing.

## Review Focus

1. **A highlight across two lines** must keep the space between them ("of the", not "ofthe"). Task 10.
2. **Someone else signs in on the same browser** while the first person has unsent changes: those changes must not be sent as, or shown to, the second person. Tasks 5 and 6.
3. **A stranger signs up by email using Kent's address** without verifying it: they must be refused even though the address is on the allowed list. Task 3.
4. **A change the server will never accept** (its document was deleted on another device) must not block later saves or vanish silently. Task 6.
5. **Reopening a document with unsent changes** must show the newer unsent text, not the older saved text. Task 6.

## Before Task 2: what Kent sets up

Claude can't do these, because they create accounts and keys. Nothing here gets pasted into chat.

1. Create a Neon project named `lockin` in **AWS Singapore**, and turn on Better Auth for it.
2. In Settings, Better Auth: turn **off** "Sign-up with Email". Keep Google on.
3. Create a private bucket named `pdfs`, and a storage credential with read and write.
4. Create a branch named `test`. On that branch only, turn "Sign-up with Email" **on**, so tests can sign in without Google.
5. Fill in `.env.local` (main branch) and `.env.test.local` (test branch) from `.env.example`. Add `LOCKIN_TEST=yes` to the test file only.
6. After the first migration, give the limited role a password in Neon's SQL editor on both branches, then put its address in `DATABASE_URL`: `alter role lockin_app with login password '<a long random password>'`.

## File Structure

```
migrations/0001_tables.sql, 0002_access.sql
scripts/migrate.ts            applies new migrations in order, once each
scripts/storage-setup.ts      limits the bucket to the app's own addresses
scripts/copy-pdfjs.ts         copies PDF.js fonts, cmaps and wasm into public/pdfjs
src/proxy.ts                  sends signed-out people to /sign-in
src/app/layout.tsx, globals.css
src/app/sign-in/page.tsx, src/app/private/page.tsx
src/app/(app)/page.tsx                Library
src/app/(app)/d/[id]/page.tsx         Study or class note
src/app/api/auth/[...path]/route.ts, api/changes/route.ts, api/define/route.ts
src/actions/auth.ts, subjects.ts, documents.ts, uploads.ts, search.ts
src/lib/types.ts, limits.ts, schemas.ts, action-result.ts, env.ts, cn.ts, theme.ts, use-theme.ts, dates.ts
src/lib/auth.ts, viewer.ts, allowed.ts, same-origin.ts
src/lib/db.ts, queries.ts, changes.ts
src/lib/storage.ts, pdf-files.ts, security-policy.ts
src/lib/outbox.ts, use-autosave.tsx, apply-pending.ts
src/lib/anchor.ts, strip.ts, selection.ts, define.ts
src/components/ui/            button, field, toast, dialog, menu (from SantaCircle and Stillwater)
src/components/library/       subject-list, document-list, import-dialog, upload-row, search-box
src/components/study/         study, pdf-pane, highlight-layer, page-strip, page-ends, selection-bar, note-list, keyword-list
tests/unit, tests/db, tests/e2e, tests/fixtures/make-pdf.ts
```

---

### Task 1: Project skeleton, theme and tokens

**Files:** Create the config files, `src/app/layout.tsx`, `globals.css`, `src/lib/{cn,theme,use-theme,env,limits,types,action-result}.ts`, `src/components/ui/*`, `src/components/theme-toggle.tsx`, `.env.example`, `.gitignore`, `README.md`. Test: `tests/unit/security-policy.test.ts`, `tests/e2e/theme.spec.ts`. Copy from `~/Projects/SantaCircle`: `tsconfig.json`, `eslint.config.mjs`, `.gitignore`, `.npmrc`, `.nvmrc`, `lib/{cn,theme,use-theme,action-result}.ts`, `ui/{button,field,toast}.tsx`. Copy from `~/Projects/OS_Scheduling`: `Modal.tsx` as `ui/dialog.tsx`, and its dialog styles.

**Interfaces — Produces** (`src/lib/types.ts`):

```ts
export type Color = "yellow" | "blue" | "pink";
export type MarkState = "got_it" | "look_again";
export type Rect = { x: number; y: number; w: number; h: number };
export type Subject = { id: string; name: string; color: Color; examOn: string | null };
export type Doc = { id: string; subjectId: string; title: string; isPdf: boolean; pageCount: number | null; fileSize: number | null; ready: boolean; lastPage: number; createdAt: string };
export type Note = { id: string; documentId: string; term: string; meaning: string; color: Color; page: number | null; rects: Rect[] | null; step: number; dueOn: string | null; createdAt: string };
export type PageMark = { page: number; state: MarkState };
export type StudyData = { doc: Doc; subject: Subject; notes: Note[]; marks: PageMark[] };
```

Also `limits.ts` (`MAX_FILE_BYTES`, `TOTAL_BYTES`, `MAX_RECTS`), and `Button`, `Field`, `Dialog`, `Toast` with an optional `action: { label: string; onClick: () => void }`. A toast with an action stays for 8 seconds, others for 3.5.

- [ ] **Step 1:** `git init` in `~/Projects/Lockin`, move the `docs` folder and `final.html` (as `docs/final.html`) in. Commit `docs: add design spec and stage 1 plan`.
- [ ] **Step 2:** Add `package.json` with the pinned versions above and scripts `dev`, `build`, `start`, `lint`, `typecheck` (`next typegen && tsc --noEmit`), `test`, `test:db`, `test:e2e` (both load `.env.test.local` with `node --env-file-if-exists`), `migrate` (`.env.local`) and `migrate:test` (`.env.test.local`). Run `npm install`, then `npm audit`. Report any high or critical finding to Kent. Commit.
- [ ] **Step 3:** Add a plain `src/app/page.tsx` with the app name and the theme toggle. Task 3 replaces it. Write the failing e2e test `theme.spec.ts`: with a dark system setting, `html` has class `dark` before first paint; pressing the toggle gives light; a reload keeps light; `document.body.scrollWidth` equals 375 at 375px.
- [ ] **Step 4:** Add the tokens from spec section 6 to `globals.css` on `:root` and `.dark`, mapped with `@theme inline`, plus `--ease-soft: cubic-bezier(0.22, 1, 0.36, 1)` and the reduced-motion block from Stillwater. Load Onest with `next/font`. `THEME_KEY` is `lockin-theme`. The toggle cross-fades in 520 ms with `document.startViewTransition` when it exists and motion is allowed.
- [ ] **Step 5:** Build the policy in `src/lib/security-policy.ts` as `contentSecurityPolicy(options: { isDev: boolean; storageEndpoint?: string; authBaseUrl?: string }): string`, unit-tested first: with both addresses, only their origins appear, in `connect-src` and `form-action`; with neither, no empty entry appears; `'unsafe-eval'` only in dev. `next.config.ts` security headers as in SantaCircle, with these changes to the policy: `connect-src 'self'` plus the origin of `STORAGE_ENDPOINT`; `script-src` adds `'wasm-unsafe-eval'`; `worker-src 'self' blob:`; `img-src 'self' data: blob:`; `form-action 'self'` plus the origin of `NEON_AUTH_BASE_URL` and `https://accounts.google.com`. A missing address adds nothing, since Task 1 runs before the Neon setup. `vercel.json` region is `sin1`.
- [ ] **Step 6:** Run `npm run test:e2e -- theme`. Expected: PASS. Commit tokens, theme, headers and UI parts as separate commits.

### Task 2: Database, row security and the owner helper

**Files:** Create `migrations/*.sql`, `scripts/migrate.ts`, `src/lib/db.ts`, `src/lib/queries.ts`. Test: `tests/db/access.test.ts`.

**Interfaces — Produces:**

```ts
// db.ts, server-only
export type Sql = NeonQueryFunction<false, false>;
export async function asOwner(owner: string, build: (sql: Sql) => NeonQueryPromise<false, false>[]): Promise<unknown[][]>;
// queries.ts, server-only. Rows are parsed with zod, so callers get typed values.
export async function listSubjects(owner: string): Promise<Subject[]>;
export async function listDocuments(owner: string, subjectId: string): Promise<Array<Doc & { marks: PageMark[]; toExplain: number; noteCount: number }>>;
export async function getStudy(owner: string, documentId: string): Promise<StudyData | null>;
```

`asOwner` runs one `sql.transaction([...])` whose first query is ``sql`select set_config('app.user_id', ${owner}, true)` `` and returns the results without that first entry.

- [ ] **Step 1:** Write `0001_tables.sql` from spec section 8. Decisions the spec leaves open: ids are `uuid`; `owner` is `text`; `subjects` and `documents` have `unique (id, owner)`, and children use composite foreign keys `(subject_id, owner)` and `(document_id, owner)` with `on delete cascade`; colours are `check (color in ('yellow','blue','pink'))`; `file_size` is `integer`; pages are `between 1 and 5000`; `rects` is checked with `jsonb_array_length(rects) between 1 and 50`. Index every foreign key.
- [ ] **Step 2:** Write `0002_access.sql`: `create role lockin_app nologin nobypassrls`, grant it usage and `select, insert, update, delete` on the four tables only, enable row security on all four, and one policy per table for all commands: `using (owner = current_setting('app.user_id', true)) with check (owner = current_setting('app.user_id', true))`.
- [ ] **Step 3:** Write `scripts/migrate.ts`: reads `DATABASE_URL_OWNER`, connects with the driver's `Pool` (its `neon()` form can't run a file of several statements), applies files not yet in a `migrations` table, each in its own transaction, and prints file names only.
- [ ] **Step 4:** Write the failing db test. In `vitest.config.ts`, alias `server-only` to its own `empty.js`, or importing `db.ts` throws. Each test creates two random owner ids and deletes its rows at the end.

```ts
test("the app role can't skip row security", async () => {
  const [[role]] = await asOwner(a, (sql) => [sql`select rolbypassrls, rolsuper from pg_roles where rolname = current_user`]);
  expect(role).toEqual({ rolbypassrls: false, rolsuper: false });
});
test("without an owner nothing is visible", ...);                      // asOwner("", select) returns []
test("one owner can't read, change or delete another's rows", ...);    // all four tables, 0 rows affected
test("a row can't claim another owner", ...);                          // insert with owner b as a: rejects
test("a note can't attach to another owner's document", ...);          // rejects
test("deleting a subject removes its documents, notes and marks", ...);
test("a PDF needs path, page count and size together", ...);           // rejects when only one is set
```

- [ ] **Step 5:** Ask Kent to approve the migration, then run `npm run migrate:test`, and have Kent set the role password there. Run `npm run test:db`. Expected: PASS. Then the same for the main branch.
- [ ] **Step 6:** Implement `queries.ts`. `exam_on` and `due_on` are selected as `::text`, so no time zone shifts them. `created_at` is returned as `toISOString()` gives it, because notes are compared and sent back in that form. `getStudy` returns notes in page order, then top-to-bottom by the first rect, then keywords by `created_at`. Commit migration, helper and queries separately.

### Task 3: Sign-in and the private list

**Files:** Create `src/lib/{auth,viewer,allowed}.ts`, `src/proxy.ts`, `src/app/api/auth/[...path]/route.ts`, `src/app/sign-in/page.tsx`, `src/app/private/page.tsx`, `src/actions/auth.ts`. Test: `tests/unit/allowed.test.ts`, `tests/e2e/sign-in.spec.ts`, `tests/e2e/helpers.ts`.

**Interfaces — Produces:**

```ts
export function isAllowed(user: { email: string; emailVerified: boolean }, list: string): boolean; // allowed.ts
export type Viewer = { id: string };
export async function requireViewer(): Promise<Viewer>;        // pages and actions: redirects to /sign-in or /private
export async function getViewer(): Promise<Viewer | null>;     // routes: null means answer 401
export async function signInAs(page: Page, name: string): Promise<{ userId: string }>; // tests/e2e/helpers.ts
```

- [ ] **Step 1:** Write the failing unit test for `isAllowed`: listed and verified is true; **listed but not verified is false**; unlisted is false; case and spaces in the list don't matter; an empty list allows nobody.
- [ ] **Step 2:** Implement it, plus `auth.ts` with `createNeonAuth({ baseUrl, cookies: { secret }, logLevel: "error" })`.
- [ ] **Step 3:** `proxy.ts` uses `auth.middleware({ loginUrl: "/sign-in", publicRoutes: ["/sign-in", "/private"] })` and matches everything except `_next`, `pdfjs`, icons and `/api`. The page Google returns to must be matched, because `@neon/auth` finishes the sign-in inside its middleware. Routes check the viewer themselves.
- [ ] **Step 4:** Sign-in page and actions as in SantaCircle's `actions/auth.ts`, using `auth.signIn.social({ provider: "google", callbackURL: "/" })`. Failure copy: "Google sign-in didn't finish. Try again." `/private` reads "Lockin is private for now." with Sign out. Both pages carry the theme toggle. Remove Task 1's plain page, and point `theme.spec.ts` at `/sign-in`.
- [ ] **Step 5:** `signInAs(page, name)` uses `<name>@example.test`, one name per test so tests can run side by side. With `DATABASE_URL_OWNER` it deletes that user and their rows left from an earlier run, signs them up through `/api/auth/sign-up/email` with a random password, sets `"emailVerified" = true` in `neon_auth.user`, then signs in again, because the session cookie remembers the old value for 5 minutes. All names live in `tests/e2e/names.ts`, which the Playwright config joins into `ALLOWED_EMAILS`. It refuses any app address except localhost.
- [ ] **Step 6:** E2e: signed out, `/` goes to `/sign-in`; an allowed verified user sees the Library; **an allowed but unverified user sees `/private`**; `POST /api/changes` signed out answers 401 (add this last one in Task 5). Run, expect PASS, commit.
- [ ] **Step 7:** By hand with Kent: one real Google sign-in on localhost.

### Task 4: Library with subjects and class notes

**Files:** Create `src/app/(app)/{layout,page}.tsx`, `src/actions/{subjects,documents}.ts`, `src/lib/{schemas,dates}.ts`, `src/components/library/{subject-list,document-list}.tsx`, `ui/menu.tsx`. Test: `tests/unit/dates.test.ts`, `tests/e2e/library.spec.ts`.

**Interfaces — Produces:**

```ts
createSubject(input: { name: string; color: Color; examOn: string | null }): Promise<ActionResult & { id?: string }>
updateSubject(input: { id: string; name: string; color: Color; examOn: string | null }): Promise<ActionResult>
createClassNote(input: { subjectId: string; title: string }): Promise<ActionResult & { id?: string }>
updateDocument(input: { id: string; title?: string; subjectId?: string; lastPage?: number }): Promise<ActionResult>
export function localToday(now?: Date): string;                    // "2027-01-18" in the browser's own zone
export function examLabel(examOn: string | null, today: string): string;
```

The chosen subject is in the URL as `/?s=<id>`. `deleteSubject` and `deleteDocument` come in Task 8, because they must remove files first.

- [ ] **Step 1:** Failing unit test for `examLabel` with today `2027-01-01`: `2027-01-18` gives "Exam in 17 days, 18 January"; tomorrow gives "Exam tomorrow, 2 January"; today gives "Exam today"; a past date gives "Exam was 20 December"; null gives "No exam date yet".
- [ ] **Step 2:** Implement `dates.ts`, the zod schemas and the actions. Each action calls `requireViewer`, parses, then uses `asOwner`. Changing a row that isn't there returns "This was deleted. Refresh to see the latest."
- [ ] **Step 3:** Build the Library from spec 5.2 and `final.html`: subject column (a sideways row on phones), document rows, both empty states, rename and move from a menu. The exam label is counted in the browser. A new class note is titled "Class notes, 1 January" from the local date.
- [ ] **Step 4:** Add `loading.tsx` for the Library and for `/d/[id]`, showing the real layout without content, so a sleeping database never means a blank screen.
- [ ] **Step 5:** E2e: first visit shows "Add your first subject"; add, rename and recolour a subject; add a class note; rename it; move it to another subject; all of it survives a reload; no sideways scroll at 375px. Expect PASS, commit per piece.

### Task 5: The changes route

**Files:** Create `src/lib/{changes,same-origin}.ts`, `src/app/api/changes/route.ts`; extend `schemas.ts`. Test: `tests/unit/changes.test.ts`, `tests/db/changes.test.ts`.

**Interfaces — Produces:**

```ts
export type NoteInput = Omit<Note, "step" | "dueOn">;   // createdAt comes from the browser and is used on insert only
export type Change =
  | { type: "saveNote"; note: NoteInput; restore?: { step: number; dueOn: string | null } }
  | { type: "deleteNote"; id: string; documentId: string }
  | { type: "markPage"; documentId: string; page: number; state: MarkState | null };
export const requestSchema: z.ZodType<{ owner: string; change: Change; today: string }>;   // owner is whose queue it came from
export async function applyChange(owner: string, change: Change, today: string): Promise<"ok" | "gone">;
export function sameOrigin(request: Request): boolean;   // Origin header's host equals the Host header; missing Origin is false
```

Route answers: 204 saved, 400 bad input, 401 signed out or `owner` isn't the signed-in user, 403 wrong origin, 409 gone (its document or note belongs to nobody the viewer owns), 500 with no details.

- [ ] **Step 1:** Failing unit tests for the schema: rects outside 0 to 1, 51 rects, a page without rects, rects without a page, a blank term, a 4001-character meaning, a term or meaning holding `\u0000` (Postgres can't store it) and an unknown type are all refused. `today` more than one day from the server's date is refused.
- [ ] **Step 2:** Failing db tests for `applyChange`: saving the same note twice leaves one row; saving over another owner's note id answers `gone` and changes nothing; saving to a deleted document answers `gone`; deleting twice is `ok`; `state: null` removes the mark. **Due date:** set to `today` when a meaning is first written, unchanged by later edits, null when the meaning is cleared, and `restore` puts back `step` and `dueOn` on an undo. **Order:** two keywords saved in reverse still list in the order they were typed.
- [ ] **Step 3:** Implement. `saveNote` is one upsert, and `document_id` never changes on conflict. Foreign key failure (`23503`) and row security failure (`42501`) both map to `gone`.
- [ ] **Step 4:** Add the signed-out 401, wrong-origin 403 and **another person's `owner` 401** e2e checks. The last one matters: a tab left open by one person must not save, or quietly drop, their changes under whoever signed in next. The route answers these itself and never redirects. Run all three suites, expect PASS, commit.

### Task 6: The save queue

**Files:** Create `src/lib/{outbox,apply-pending}.ts`, `src/lib/use-autosave.tsx`. Test: `tests/unit/outbox.test.ts`, `tests/unit/apply-pending.test.ts`.

**Interfaces — Consumes:** `Change`, `StudyData`, `localToday`. **Produces:**

```ts
export type SendResult = "ok" | "retry" | "refused" | "signed-out";
export type SaveStatus = { kind: "saved" | "saving" | "retrying" | "signed-out"; refused: number };
export type Outbox = ReturnType<typeof createOutbox>;
export function createOutbox(options: {
  userId: string; storage: Storage; send: (change: Change) => Promise<SendResult>; onStatus: (status: SaveStatus) => void;
}): {
  push(change: Change, delayMs?: number): void; pending(documentId?: string): Change[]; refused(): Change[];
  flush(): Promise<void>; dropDocument(documentId: string): void; clear(): void; stop(): void;
};
export function applyPending(data: StudyData, changes: Change[]): StudyData;
export function useAutosave(): { push: (change: Change, delayMs?: number) => void; status: SaveStatus; outbox: Outbox }; // context set in (app)/layout
```

Storage design: every change is its own `localStorage` entry, keyed `lockin:${userId}:${sequence}`, so two tabs never overwrite each other's list. A new change removes older waiting entries for the same note or page once it is written. `delayMs` postpones the next send, and a send then takes everything waiting, in order. Sending holds `navigator.locks.request("lockin-send")`, so only one tab sends at a time.

- [ ] **Step 1:** Failing outbox tests, with fake timers and a fake storage:
  - a pushed change is in storage before `send` is called, and leaves only after `ok`
  - changes go out in the order they were made
  - five quick saves of one note send once, with the last text
  - an edit made while the same note is being sent is sent afterwards
  - `retry` waits 2, 5, then 15 seconds, then tries again on the `online` event, on a new change, or when the tab is shown
  - **a refused change is set aside and the next one still sends; `status.refused` is 1**
  - `signed-out` keeps everything and stops trying
  - **an outbox for user B never lists, sends or clears user A's entries**
  - when storage throws (full or blocked), the change is still sent from memory
- [ ] **Step 2:** Implement `createOutbox`. The real sender is `sendChange(owner: string, change: Change)`. It posts `{ owner, change, today: localToday() }` with a 10 second timeout. `today` is read when sending, so a change queued days ago isn't refused for its date. 204 is `ok`; 401 is `signed-out`; 400, 403 and 409 are `refused`; anything else is `retry`.
- [ ] **Step 3:** Failing tests for `applyPending`: **waiting text replaces the saved text**; a waiting new note appears in the right place; a waiting delete hides its note; a waiting mark shows. Implement.
- [ ] **Step 4:** Header status copy: "Saving", "Saved", "Not saved yet. Retrying", "Signed out. Sign in to save", and "1 change couldn't be saved" with a **Copy text** button that also clears it. Sign out waits for the queue, or warns "3 changes aren't saved yet" with "Stay" and "Sign out anyway". Commit.

### Task 7: Class note screen

**Files:** Create `src/app/(app)/d/[id]/page.tsx`, `src/components/study/{study,keyword-list}.tsx`. Test: `tests/e2e/class-note.spec.ts`.

**Interfaces — Produces:** `<KeywordList notes onSave onDelete />` where `onSave(note: NoteInput, delayMs?: number)` and `onDelete(note: Note)`. `study.tsx` owns the notes and marks in state, starts from `applyPending(data, outbox.pending(doc.id))`, and is the only caller of `push`.

- [ ] **Step 1:** Failing e2e: open a class note and the keyword field has focus; typing `Dispatcher`, Enter, `Preemption`, Enter adds two rows and keeps focus; the count reads "2 to explain", then "1 to explain" after writing a meaning; reload keeps everything; Delete then Undo brings back the row **with its meaning**; `<img src=x onerror=alert(1)>` shows as text.
- [ ] **Step 2:** Failing e2e for a dropped connection: go offline, add a keyword and edit a meaning, see "Not saved yet. Retrying", go back online, see "Saved", reload, and both are there. Then block only `/api/changes`, edit a meaning, reload, and the newer text shows.
- [ ] **Step 3:** Implement from spec 5.5. Meanings are growing text boxes that push on every keystroke with a 600 ms send delay. Ids come from `crypto.randomUUID()`. The Undo toast lasts 8 seconds. A missing document shows "This document was deleted." with a link to the Library. Expect PASS, commit.

### Task 8: Importing, opening and deleting PDFs

**Files:** Create `src/lib/{storage,pdf-files}.ts`, `src/actions/uploads.ts`, `scripts/{storage-setup,copy-pdfjs}.ts`, `src/components/library/{import-dialog,upload-row}.tsx`, `tests/fixtures/make-pdf.ts`; extend `actions/{subjects,documents}.ts`. Test: `tests/unit/pdf-files.test.ts`, `tests/db/uploads.test.ts`, `tests/e2e/import.spec.ts`.

**Interfaces — Produces:**

```ts
// types.ts. Kept apart from ActionResult, whose own `fields` holds form errors
export type UploadLink = { url: string; fields: Record<string, string> };
// storage.ts, server-only
export const keyFor = (owner: string, documentId: string) => `${owner}/${documentId}.pdf`;
export async function uploadLink(key: string): Promise<UploadLink>; // 120 s, PDF type, 1 to MAX_FILE_BYTES
export async function downloadLink(key: string): Promise<string>;                                       // 3600 s
export async function inspectObject(key: string): Promise<{ size: number; isPdf: boolean } | null>;     // isPdf: "%PDF-" within the first 1024 bytes
export async function removeObject(key: string): Promise<void>;                                         // fine when already gone
// uploads.ts, server actions
startUpload(input: { id: string; subjectId: string; title: string; pageCount: number; fileSize: number }): Promise<ActionResult & { link?: UploadLink }>
finishUpload(id: string): Promise<ActionResult>
openPdf(id: string): Promise<ActionResult & { url?: string }>
// pdf-files.ts, browser
export type ImportProblem = "not-pdf" | "too-big" | "locked" | "damaged" | "stopped" | "full";
export function problemFor(error: { name: string }): ImportProblem;
export async function checkPdf(file: File): Promise<{ ok: true; pageCount: number } | { ok: false; problem: ImportProblem }>;
export function uploadPdf(file: File, link: UploadLink, onProgress: (share: number) => void): { done: Promise<void>; cancel(): void };
export async function loadPdf(documentId: string, userId: string, onProgress: (share: number) => void): Promise<Blob>;
export async function forgetPdfs(userId: string): Promise<void>;
// make-pdf.ts
export function makePdf(pages: string[][]): Uint8Array;   // plain PDF 1.4, Helvetica, one text line per string, no package
```

- [ ] **Step 1:** Failing unit tests: `problemFor` maps `PasswordException` to `locked` and `InvalidPDFException` to `damaged`; the message for a 72 MB file is exactly the spec's; `makePdf` output starts with `%PDF-`. Implement the messages from the table in spec 5.3. `checkPdf` opens the file with PDF.js, so this file sets `workerSrc` too.
- [ ] **Step 2:** `storage-setup.ts` sets the bucket's allowed origins to `NEXT_PUBLIC_APP_URL` and `http://localhost:3000`, and `http://localhost:3100` on the test branch. `copy-pdfjs.ts` runs before `dev` and `build`; its output is git-ignored.
- [ ] **Step 3:** Failing tests against the test branch's bucket, faking only `@/lib/viewer`: `startUpload` refuses when the total would pass 4 GB; the link refuses a 51 MB body and a `text/plain` body; `finishUpload` on a renamed text file removes the file and the row and says "That file isn't a PDF."; `finishUpload` records the real size, not the claimed one; `openPdf` for another owner's document fails; `openPdf` before `ready` fails.
- [ ] **Step 4:** Implement storage and actions. `startUpload` may be called again with the same id while the row isn't ready, which is how Try again works. The path is built from the session's user, never from input.
- [ ] **Step 5:** `deleteDocument(id)` and `deleteSubject(id)`: files first, then rows. A failed file delete leaves the row and says "Couldn't delete it. Try again." Both ask first, naming what goes ("Delete Operating systems, with 4 documents and 61 notes?"), then call `outbox.dropDocument` and drop the cached PDF.
- [ ] **Step 6:** Import UI from spec 5.3: button and drop anywhere on the Library. The new row's strip fills from left to right with real upload progress, with Cancel. The title is the file name without `.pdf`, cut to 120 characters. A row that isn't ready and isn't uploading in this tab shows "Upload stopped. Try again." with Try again and Delete.
- [ ] **Step 7:** `loadPdf` looks in the browser cache `lockin-pdfs-${userId}` first, then downloads with progress and stores it. If the cache is full or blocked, it still returns the file. Sign out calls `forgetPdfs`.
- [ ] **Step 8:** E2e: import a 3-page fixture and land on its page; import a text file and read the message; block the upload midway and see "Upload stopped", then Try again works; cancel leaves nothing behind; delete asks, then removes it; reopening makes no second request to storage. By hand: a locked PDF, and a 40 MB file on a slow connection, to confirm the 2 minute link covers the start of the upload and not all of it. If Neon cuts it off, raise the link to 15 minutes and note it in the spec. Commit per piece.

### Task 9: PDF pane, strip, marks and keys

**Files:** Create `src/lib/strip.ts`, `src/components/study/{pdf-pane,page-strip,page-ends}.tsx`; extend `study.tsx`. Test: `tests/unit/strip.test.ts`, `tests/e2e/reading.spec.ts`.

**Interfaces — Produces:**

```ts
export type Bar = { from: number; to: number; fill: number };
export function stripBars(pageCount: number, marks: PageMark[], width: number): Bar[]; // got_it = 1, look_again = 0.5, averaged over the bar's pages
// pdf-pane.tsx, loaded with next/dynamic and ssr: false
<PdfPane ref={paneRef} file={blob} pageCount={number} marks={PageMark[]} startPage={number}
  onPage={(page: number) => void} onMark={(page: number, state: MarkState | null) => void}
  onSelect={(selection: PageSelection | null) => void} renderLayer={(page: number) => ReactNode} />
export type PaneHandle = { goTo(page: number, options?: { glow?: boolean }): void; focus(): void };
```

`PageSelection` comes from Task 10. Until then `onSelect` and `renderLayer` are optional.

- [ ] **Step 1:** Failing unit tests for `stripBars` (3px gaps, 6px minimum): 24 pages at 343px gives 24 bars; 300 pages at 343px gives 38 bars that cover pages 1 to 300 with no gap or overlap; two pages in one bar, one got and one unmarked, fill 0.5. Implement.
- [ ] **Step 2:** Implement `pdf-pane`. Set `workerSrc` in this same file, from `pdfjs-dist/build/pdf.worker.min.mjs`. Point `cMapUrl`, `standardFontDataUrl` and `wasmUrl` at `/pdfjs/...`. Turn off PDF scripting and the annotation layer. Every page keeps its real height as a placeholder; only pages within one screen of the view are drawn, so the scroll position never jumps. Zoom in, zoom out and fit to width, from 50% to 300%.
- [ ] **Step 3:** Port the reading behaviour from `final.html`: `go`, `onScroll`, the guard that ignores scroll events while gliding, and space after the last page so it can become current. `scrollTo` uses absolute positions. Jumps over 1.5 screens don't glide.
- [ ] **Step 4:** Opening a PDF puts focus in it, so arrows, Space and Page Down scroll at once. The current page shows G and L on its buttons. The strip is one range input with the text "Page 7, got it". Look again and Got it sit at the end of each page. G and L work only while focus is inside the PDF side, mark, then go to the next page. Esc in a note focuses the PDF. The last page read is saved with `updateDocument`, 2 seconds after scrolling stops.
- [ ] **Step 5:** A document with no selectable text on any page shows the scanned-PDF line from spec 5.4. If the file can't load, show "This PDF couldn't be opened. Check your connection, then try again." with Try again, and leave the notes usable.
- [ ] **Step 6:** E2e with a 24-page fixture: G four times quickly marks four pages and lands on page 11 when starting from 7; G while typing in a note types a "g" and marks nothing; Esc returns focus; clicking Got it twice clears it; dragging the strip to 24 makes 24 current; a reload opens on the last page; a 300-page fixture never has more than 12 pages drawn. Expect PASS, commit.

### Task 10: Highlights and explanations

**Files:** Create `src/lib/{anchor,selection}.ts`, `src/components/study/{highlight-layer,selection-bar,note-list}.tsx`; extend `study.tsx`. Test: `tests/unit/anchor.test.ts`, `tests/e2e/highlight.spec.ts`.

**Interfaces — Produces:**

```ts
type Box = { left: number; top: number; width: number; height: number };
export function toPageRects(boxes: Box[], page: Box): Rect[];
export function cleanTerm(text: string): string;            // joins lines with one space, mends "sched-\nuling", drops \u0000, trims, cuts at 1000
export type PageSelection = { page: number; term: string; rects: Rect[]; anchor: Box; word: string | null };
export function readSelection(selection: Selection): PageSelection | null;
```

`toPageRects` clips to the page, drops empty boxes, and joins boxes on one line (vertical overlap of at least half the smaller height, and a gap of at most 1% of the page width). Values are rounded to 5 decimals. `word` is set only when the term is one word of letters, apostrophes or hyphens, up to 40 characters.

- [ ] **Step 1:** Failing unit tests: the same selection measured at 100% and 250% zoom gives equal rects; two touching boxes on a line become one; two lines stay two; a box past the page edge is clipped; 60 lines give 50 rects; **`cleanTerm("end of\nthe line")` is "end of the line"**; `cleanTerm("sched-\nuling")` is "scheduling". Implement.
- [ ] **Step 2:** `readSelection` takes its text from `Selection.toString()`, because a Range drops the line breaks PDF.js puts between lines. A selection over two pages keeps only the first page's part. A selection outside the page text gives null.
- [ ] **Step 3:** The selection bar from spec 5.4 (three named colours, Explain) appears below the selection, stays on screen, and closes on Esc. A colour saves the highlight. Explain saves it in the last used colour and moves the cursor to its meaning, switching to Notes on a phone.
- [ ] **Step 4:** `highlight-layer` draws rects as percentages, blended so the text stays readable, under the selectable text. A click on the page that lands inside a highlight, with nothing selected, focuses its note. Terms in the note list are the keyboard route: Enter goes to the highlight, which glows once. The term can be edited.
- [ ] **Step 5:** E2e: highlight one word and one two-line phrase in the fixture; the notes list shows both with their page numbers **and the phrase has its space**; zooming keeps the highlight over the same word within 2px; reload keeps it; recolour; delete and Undo restore the highlight and its text; everything works at 375px. By hand: selecting on Kent's phone doesn't fight the system's own menu. Expect PASS, commit.

### Task 11: Dictionary

**Files:** Create `src/lib/define.ts`, `src/app/api/define/route.ts`; extend `selection-bar.tsx`. Test: `tests/unit/define.test.ts`.

**Interfaces — Produces:** `POST /api/define` with `{ word }` answers `{ word, meaning, url }` or 404. `parseDefinition(body: unknown): { meaning: string; url: string } | null`.

- [ ] **Step 1:** Failing unit tests with saved sample answers: takes the first definition; an unexpected shape gives null; a definition over 4000 characters is cut; words with digits, spaces or 41 characters are refused before any request.
- [ ] **Step 2:** Implement: signed-in and same-origin only, `https://api.dictionaryapi.dev/api/v2/entries/en/` plus the encoded lowercase word, a 3 second limit, answers cached for 30 days, and no user details sent. The word is never logged.
- [ ] **Step 3:** The selection bar shows the meaning, "Use this" (fills the meaning, still editable) and a small "Wiktionary, CC BY-SA" link. While loading, the bar is already usable. When nothing is found it shows no dictionary part at all. Commit.

### Task 12: Search

**Files:** Create `src/actions/search.ts`, `src/components/library/search-box.tsx`. Test: `tests/db/search.test.ts`, extend `library.spec.ts`.

**Interfaces — Produces:** `searchNotes(query: string): Promise<Array<{ noteId: string; documentId: string; documentTitle: string; term: string; meaning: string }>>`, at most 50, newest first.

- [ ] **Step 1:** Failing db tests: finds text in terms and in meanings, in any letter case; `%` and `_` match themselves only; another owner's notes never appear; a blank query returns nothing. Implement with `ilike` and escaped wildcards.
- [ ] **Step 2:** Search 250 ms after typing stops. An older answer never replaces a newer one. It is an action and not a URL query, so notes stay out of addresses and logs. A result opens `/d/<id>#note-<noteId>`, scrolled to that note and its page. The empty state reads "No note has that word. Try a shorter one." Commit.

### Task 13: Motion, phone layout and the whole journey

**Files:** Extend `globals.css` and the study and library components. Test: `tests/e2e/journey.spec.ts`, `tests/e2e/looks.spec.ts`.

- [ ] **Step 1:** Add the three signature moments and quiet feedback from spec 6.1, porting the keyframes and delays from `final.html` (`rise`, `row`, `fill`, `settle`, `sweep`). Dots show on a page only after it has taken 150 ms, and lift when that page has drawn. Entrances play once for each document opened.
- [ ] **Step 2:** Phone layout from `final.html`: a bottom bar with PDF and Notes, one pane at a time. Switching keeps the scroll position and page.
- [ ] **Step 3:** `looks.spec.ts`: with reduced motion, `document.getAnimations()` is empty after opening a PDF, and pages and notes are visible. Every screen at 1440px and 375px, light and dark, has no sideways scroll and no console errors, and saves a screenshot. Look at each screenshot next to `final.html`.
- [ ] **Step 4:** `journey.spec.ts`, by keyboard only: sign in, add a subject, import, mark three pages with G and L, open a note, write a meaning, Esc, reload, everything is there. Also a tab closed during an upload leaves a row that can be retried or deleted.
- [ ] **Step 5:** Check that contrast is at least 4.5:1 for text and 3:1 for the strip, input outlines and focus rings, in both themes. Commit.

### Task 14: Release checks

- [ ] **Step 1:** Run lint, typecheck, all three test suites, `npm run build` and `npm audit`. Report failures with their output.
- [ ] **Step 2:** Run `/security-review` and list what it finds. Fix high and medium findings, each in its own commit.
- [ ] **Step 3:** Search the built browser files for the env names marked server-only. Expected: none.
- [ ] **Step 4:** Ask Kent before deploying. Kent adds the env values on Vercel (without `DATABASE_URL_OWNER`), a Google sign-in client of their own in Neon, and the site address as a trusted domain, and turns off "Allow Localhost" once local work uses another branch.
- [ ] **Step 5:** On the live site, a sign-up by email is refused. This matters: someone who registers Kent's address with a password first could share the account once Kent signs in with Google.
- [ ] **Step 6:** By hand with Kent: one real lecture PDF on their laptop and phone, from import to every page marked. Stage 1 is done when Kent can use it for a real class.

---

Tasks 15 and 16 came from Kent trying the Library on 2027-01-01. They run right after Task 5, before Task 6, so
later screens get the icons and colours from the start. Kent approved the migration (both branches) and
`lucide-react` in chat.

### Task 15: Subject colours and icons

**Files:** Create `migrations/0003_subject_colours_and_study_days.sql`, `src/lib/hue.ts`,
`src/components/library/colour-pad.tsx`. Modify `package.json`, `globals.css`, `types.ts`, `schemas.ts`, `queries.ts`,
`src/actions/subjects.ts`, `subject-list.tsx`, `document-list.tsx`, `frame.tsx`, `theme-toggle.tsx`, `ui/menu.tsx`, and every
test and seed that gives a subject a colour. Test: `tests/unit/hue.test.ts`, `tests/db/{access,actions,queries}.test.ts`,
`tests/e2e/library.spec.ts`.

**Interfaces. Produces:**

```ts
export type SubjectColor = { hue: number; strength: number };   // whole numbers, 0-359 and 0-100
export type Subject = { id: string; name: string; color: SubjectColor; examOn: string | null };
export function freshHue(used: number[]): number;   // middle of the widest gap around the circle; 247 when none are used
export function SubjectDot(props: { color: SubjectColor }): ReactNode;
```

`Color` (yellow, blue, pink) stays for highlights only.

- [ ] **Step 1: The migration,** exactly this. Row security on `study_days` matches the other tables.

```sql
-- Subject colours become a spot on a palette. Highlights keep their three names.
alter table subjects add column hue smallint, add column strength smallint;

update subjects set
  hue = case color when 'yellow' then 95 when 'blue' then 247 else 12 end,
  strength = case color when 'yellow' then 86 when 'blue' then 30 else 34 end;

alter table subjects
  alter column hue set not null,
  alter column strength set not null,
  add check (hue between 0 and 359),
  add check (strength between 0 and 100),
  drop column color;

-- One row for each day someone studied. The day is the date in their browser.
create table study_days (
  owner text not null check (owner <> ''),
  day date not null,
  primary key (owner, day)
);

revoke all on study_days from public;
grant select, insert on study_days to lockin_app;
alter table study_days enable row level security;
create policy own_rows on study_days
  using (owner = current_setting('app.user_id', true) and owner <> '')
  with check (owner = current_setting('app.user_id', true) and owner <> '');
```

  Apply it with `npm run migrate:test` only. The real branch is migrated by the controller after the review.

- [ ] **Step 2:** Failing tests. Unit: `freshHue([])` is 247; `freshHue([0])` is 180; `freshHue([350, 10])` is 180 (the
  gap across 0 is the small one); `freshHue([0, 90])` is 225; the answer is always a whole number from 0 to 359. Schema:
  hue 360, -1 and 1.5, strength 101, and a missing value are refused. Db: a subject saves and lists its hue and strength;
  one owner can't read or add another owner's `study_days`; the app can't update or delete them.
- [ ] **Step 3:** Colour. Queries return `json_build_object('hue', hue, 'strength', strength) as color`. Components pass
  hue and strength as CSS variables, and one class in `globals.css` mixes them:
  `oklch(var(--tint-l) calc(0.005 + var(--tint-c) * var(--strength) / 100) var(--hue))`, with `--tint-l` 0.88 and
  `--tint-c` 0.095 in light, 0.42 and 0.065 in dark.
- [ ] **Step 4:** `colour-pad.tsx`, in the subject form in place of the three radios. Two native range inputs named `hue` and
  `strength` sit inside the pad, visually hidden, labelled "Hue" and "Strength", so the keyboard, screen readers and
  `FormData` work natively. Left and right change the hue by 5, up and down the strength by 5, from either input. A press
  or a drag anywhere on the pad sets both (pointer capture, `touch-action: none`), and a cancelled touch leaves the last
  value. The pad shows one focus ring. Below it, two previews with the subject's name: one always light, one always dark.
  A new subject starts on `freshHue` of the subjects already there, at strength 50.
- [ ] **Step 5:** `npm install --save-exact lucide-react@1.98.0`, then `npm audit`. Icons: New subject `Plus`, New class note
  `SquarePen`, PDF row `FileText`, class note row `NotebookPen`, options button `Ellipsis`, Rename and Edit subject `Pencil`,
  Move `FolderInput`, theme `Moon` and `Sun`, Sign out `LogOut`. Size 18, stroke 1.75, `aria-hidden`; words stay on every
  button that has them. Delete the hand-drawn paths they replace.
- [ ] **Step 6:** E2e: drag on the pad and save, reload, and the same hue and strength are there; the same by keyboard alone;
  at 375px by touch without the page or dialog scrolling. Screenshots of the form and the Library in light, dark and at
  375px. Contrast: text on a subject colour passes 4.5:1 at the corners of the palette in both themes. Run every suite.
  Commits: migration with the code that needs it, pad, package, icons.

### Task 16: Study days, streak and profile

**Files:** Create `src/lib/streak.ts`, `src/app/(app)/profile/{page,loading}.tsx`, `src/components/streak.tsx`. Modify
`src/lib/{changes,queries,viewer}.ts`, `src/components/library/frame.tsx`. Test: `tests/unit/streak.test.ts`,
`tests/db/{changes,queries}.test.ts`, `tests/e2e/profile.spec.ts`.

**Interfaces. Produces:**

```ts
export type Viewer = { id: string; name: string };   // the sign-in's name; "" when there is none
export function streak(days: string[], today: string): { current: number; longest: number };
export async function listStudyDays(owner: string): Promise<string[]>;   // YYYY-MM-DD, oldest first
export async function getTotals(owner: string): Promise<{ explained: number; gotIt: number; lookAgain: number }>;
```

- [ ] **Step 1:** Failing unit tests for `streak`: no days is 0 and 0; only today is 1; a run ending yesterday still counts as
  current; one ending two days ago gives current 0 and keeps its longest; a run over a month end, a leap day and a
  daylight saving change stays whole; a day after `today` (a browser a zone ahead) breaks nothing; input in any order.
- [ ] **Step 2:** Failing db tests: a saved note and a set mark each add today's row, in the same transaction as the change; a
  second change that day adds nothing; a change answered `gone` or refused adds nothing; `deleteNote`, clearing a mark
  and an undo (`restore`) add nothing; totals count only the owner's rows, and a note with an empty meaning isn't
  explained.
- [ ] **Step 3:** Implement. `applyChange` records `today` only when the change was stored.
- [ ] **Step 4:** Top bar: the theme button, then one link to `/profile` with `Flame`, the number and the initial, named
  "Profile, 6 day streak". The number needs the browser's date, so its space is kept until then. "Sign out" moves to the
  profile page.
- [ ] **Step 5:** Profile page as in spec 5.7. Calendar: 12 columns of weeks starting on Monday, the last one holding today;
  days still to come are left blank; the whole calendar is one image named "Studied on N of the last 12 weeks' days".
  Copy: "6 days", "1 day", "Longest: 14 days". With no days yet: "No streak yet" and "Save a note or mark a page to start
  one." Without a name: "Your profile", and a person icon in place of the initial. `requireViewer` guards the page.
- [ ] **Step 6:** E2e: signed out goes to sign-in; a seeded streak shows in the top bar and on the page; a new person sees the
  empty copy; sign out works from the profile; back returns to the Library. Screenshots in light, dark and at 375px.
  Run every suite. Commits: study days, streak, top bar, page.

### Task 17: Flames and smooth transitions

From Kent, 2027-01-01, after trying the profile. Runs after Task 16 and before Task 6. The PDF and highlight moments stay
in Task 13. No new package and no migration: React's `ViewTransition` and plain CSS.

**Files:** Create `src/components/flame.tsx`. Modify `globals.css`, `streak.tsx`, `profile-frame.tsx`, `ui/{menu,toast}.tsx`,
`library/{frame,subject-list,document-list}.tsx`, and the pages and `loading.tsx` files under `src/app/(app)`. Test:
`tests/e2e/motion.spec.ts`, `tests/e2e/profile.spec.ts`.

**Interfaces. Produces:**

```ts
export function Flame(props: { lit: boolean; size: number; delay?: number; flicker?: boolean }): ReactNode;
```

- [ ] **Step 1: Flames.** Tokens `--flame`, `--flame-core` and `--flame-edge`, soft orange with a pale yellow heart, in both
  themes. Unlit is an outline, lit is filled, so the difference isn't only colour. The calendar's dots become flames:
  14px at 375px wide, 18px from 640px. On opening the profile they light in date order, 460 ms each, 16 ms apart, the
  whole wave within 1.5 s; today's then flickers three times and rests. The large flame and the one in the top bar are
  lit when today has been studied, and unlit until then. A flame that turns from unlit to lit while on screen ignites
  with one soft ring.
- [ ] **Step 2: Loading.** Waiting blocks appear after 150 ms and breathe by opacity in a wave down the screen. Each
  `loading.tsx` hands over to its page with a cross-fade, without a second entrance on top of it.
- [ ] **Step 3: Pages.** Library to profile and back: old screen out, then the new one in, all within 300 ms so motion never holds back loaded data. The top bar button's
  flame and initial are shared elements with the profile's. The top bar itself stays still.
- [ ] **Step 4: Subjects and lists.** The highlight slides between subjects. Switching shows the next subject's documents
  rising in, 60 ms apart. A new, renamed or moved row animates, and the others close the gap.
- [ ] **Step 5: Menus, messages, numbers.** Menus and toasts get an entrance of 200 ms and an exit of 150 ms. The streak
  and the three totals count up once in 600 ms; screen readers get only the final value.
- [ ] **Step 6: Tests.** With reduced motion nothing moves, every flame already shows its final state, and no flow waits.
  Without `startViewTransition` every flow still works. A click during a transition lands. Keyboard focus is the same as
  without motion. Each lit and unlit flame matches the seeded days. No layout shift from loading to loaded at 375px and
  1280px. Record frames of each transition and look at them. Run every suite. One commit per kind of motion.
