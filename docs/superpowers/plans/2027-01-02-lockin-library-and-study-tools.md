# Lockin Library and Study Tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Kent chose to work in one chat with no subagents. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Library opens on where Kent stopped and what to read today, and a PDF can be tested from memory, summarised, boxed and printed.

**Architecture:** The Library page loads every subject with its documents in one query, and a client component switches between them with a native scrolling carousel. Small page pictures live in the browser's PDF cache. Summaries and boxes travel through the existing save queue and `/api/changes`.

**Tech Stack:** Unchanged: Next.js 16.5.2, React 19.3.1, TypeScript 6.0.3 strict, Tailwind 4.3.5, zod 4.6.7, Neon, react-pdf 11.1.0, lucide-react 1.98.0, Vitest 5.1.2, Playwright 1.66.0.

**Spec:** `docs/superpowers/specs/2027-01-02-lockin-library-and-study-tools-design.md`. Clickable reference for sizes, colours and timing: `docs/library.html`.

## Global Constraints

- No new package. No AI. No new outside address.
- One migration, `0004_library_and_tools.sql`. Running it on the test branch and on the real branch each needs Kent's yes. So does every push and deploy.
- No `any`. Tailwind utilities and tokens. New CSS goes in `globals.css` only for what utilities can't say, as the flames and dots do.
- Read the matching guide in `node_modules/next/dist/docs/app/` before writing Next.js code.
- Every screen works in light, dark, at 375px, by keyboard and with reduced motion. Targets are 44px on phones. Animate only `transform` and `opacity`.
- Font stays Onest. Radii: 10px controls, 12px cards, 18px panes, 24px dialogs and the Today panel.
- Limits: summary 1 to 500 characters, page 1 to 5000, smallest box 2% of the page each way.
- Tests first, seen failing for the expected reason. Each task ends with `npm run lint && npm run typecheck && npm test`, plus the named browser tests.
- One logical change per commit, Conventional Commit subjects, no AI attribution. Check the staged diff for secrets.
- Made-up data only in tests and screenshots. Logs never hold note or summary text.
- A feature that adds a control adds its walkthrough step in `src/components/tour.tsx` in the same task, and keeps every existing step's target working.

## Review Focus

1. **Going back to the Library right after marking a page,** before the save arrives: the strip, the page number and "pages today" must already count it. Task 6.
2. **Scrolling the PDF while typing a page summary:** the words must stay on the page they were started on. Task 11.
3. **A change queued by the app's older version,** with no `boxed` in it: it must be saved, and must not turn a box into a highlight. Task 12.
4. **A save that fails during Lock in mode:** its message must stay visible while the header is hidden. Task 9.
5. **An exam today, or a subject with only class notes:** no division by zero, and no "Every page is Got it" where there are no pages. Task 2.

## File Structure

```
migrations/0004_library_and_tools.sql
src/lib/study-plan.ts          the exam plan's sums
src/lib/notebooks.ts           which document and subject to open on, and a subject's totals
src/lib/subject-icons.ts       the 18 allowed names
src/lib/shelf.ts               the carousel's sums
src/lib/page-pictures.ts       small pictures in the PDF cache
src/lib/focus-session.ts       Lock in time, kept in the browser
src/lib/sheet.ts               a document's notes and summaries grouped by page
src/lib/box-picture.ts         cuts a boxed part out of a PDF page
src/components/library/        library.tsx, shelf.tsx, today-panel.tsx, page-picture.tsx, subject-icon.tsx
src/components/study/          lock-in.tsx, page-summary.tsx, box-layer.tsx
src/components/sheet/sheet.tsx
src/app/(app)/d/[id]/sheet/page.tsx
```

Changed most: `queries.ts`, `schemas.ts`, `changes.ts`, `outbox.ts`, `apply-pending.ts`, `opening.ts`, `subject-list.tsx`, `document-list.tsx`, `frame.tsx`, both `loading.tsx` files, `study.tsx`, `note-list.tsx`, `keyword-list.tsx`, `pdf-side.tsx`, `pdf-pane.tsx`, `tour.tsx`.

---

# Release 1: the Library, exam plan, hide meanings, Lock in mode

### Task 1: The migration

**Files:** Create `migrations/0004_library_and_tools.sql`. Test: `tests/db/access.test.ts`, `tests/db/seed.ts`.

**Produces:** the columns and table in spec section 6.

```sql
alter table subjects add column icon text not null default 'book-open' check (icon ~ '^[a-z-]{1,30}$');
alter table documents add column read_at timestamptz;
alter table page_marks add column marked_on date;
-- coalesce, since a check that comes out null passes.
alter table notes add column boxed boolean not null default false,
  add check (not boxed or coalesce(jsonb_array_length(rects), 0) = 1);
```

`page_summaries` follows `page_marks` in `0001` and `0002`: the same owner check, composite foreign key with `on delete cascade`, primary key `(document_id, page)`, index, revoke, grants, row security and `own_rows` policy, with `body text not null check (char_length(body) between 1 and 500)`.

- [ ] **Step 1:** Seed one summary in `seed.ts`. Extend `access.test.ts` so every check there that lists the tables includes `page_summaries`: no truncate, nothing visible without an owner, and one person can't read, change, delete or attach to another's.
- [ ] **Step 2:** Add tests: a boxed keyword (no rects) and a boxed note with two rects are both refused with `23514`; a 501-character summary is refused; deleting a document deletes its summaries.
- [ ] **Step 3:** Run `npm run test:db`. Expected: FAIL, `relation "page_summaries" does not exist`.
- [ ] **Step 4:** Write the migration. **Ask Kent** before `npm run migrate:test`.
- [ ] **Step 5:** Run `npm run test:db`. Expected: PASS, including every older test, which proves the live version still works on the new tables. Commit `feat: make room for icons, reading dates, boxes and summaries`.

### Task 2: The exam plan's sums

**Files:** Create `src/lib/study-plan.ts`, `src/lib/notebooks.ts`. Modify `src/lib/types.ts`. Test: `tests/unit/study-plan.test.ts`, `tests/unit/notebooks.test.ts`.

**Produces:**

```ts
// types.ts
export type DatedMark = PageMark & { on: string | null };
export type LastNote = Pick<Note, "term" | "meaning" | "color" | "page" | "rects">;
export type LibraryDoc = Doc & { readAt: string | null; marks: DatedMark[]; toExplain: number; noteCount: number; lastNote: LastNote | null };

// study-plan.ts
export type StudyPlan =
  | { kind: "no-pages" } | { kind: "done" }
  | { kind: "no-date" | "today" | "past"; left: number }
  | { kind: "ahead"; left: number; days: number; goal: number; doneToday: number };
export function studyPlan(input: { examOn: string | null; today: string; total: number; left: number; doneToday: number }): StudyPlan;

// notebooks.ts
export function tally(docs: LibraryDoc[], today: string): { total: number; left: number; doneToday: number; lookAgain: number };
export function pickUp(docs: LibraryDoc[]): LibraryDoc | undefined;            // latest readAt, else newest createdAt
export function subjectToOpen(subjects: Subject[], docs: LibraryDoc[]): string | undefined; // latest readAt, else the first
```

- [ ] **Step 1:** Write the failing tests:

```ts
const plan = (over = {}) => studyPlan({ examOn: "2027-01-14", today: "2027-01-02", total: 48, left: 29, doneToday: 0, ...over });
expect(plan()).toEqual({ kind: "ahead", left: 29, days: 12, goal: 3, doneToday: 0 });
expect(plan({ left: 28, doneToday: 1 })).toMatchObject({ goal: 3, doneToday: 1 }); // the goal holds still
expect(plan({ examOn: "2027-01-02" })).toEqual({ kind: "today", left: 29 });
expect(plan({ examOn: "2027-01-01" })).toEqual({ kind: "past", left: 29 });
expect(plan({ examOn: null })).toEqual({ kind: "no-date", left: 29 });
expect(plan({ left: 0 })).toEqual({ kind: "done" });
expect(plan({ total: 0, left: 0 })).toEqual({ kind: "no-pages" });
```

  For `tally`: Look again counts as left; an unfinished upload and a class note add nothing; a Got it with `on: null` or yesterday isn't done today. For `pickUp`: an upload that hasn't finished is skipped.
- [ ] **Step 2:** Run `npm test -- study-plan notebooks`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement with `dayNumber` from `streak.ts`. Run again. Expected: PASS. Commit each file with its test.

### Task 3: Reading dates, and one query for the whole Library

**Files:** Modify `src/lib/queries.ts`, `src/lib/changes.ts`, `src/actions/documents.ts`, `src/components/study/study.tsx`. Test: `tests/db/queries.test.ts`, `tests/db/changes.test.ts`, `tests/db/actions.test.ts`.

**Produces:** `listLibrary(owner: string): Promise<LibraryDoc[]>`, all subjects at once, in `createdAt` order. Task 6 moves the Library to it, deletes `listDocuments`, and moves the tests in `actions.test.ts` and `queries.test.ts` that call the old one.

- `lastNote` is each document's newest note on its `last_page`, else its newest note of all (`distinct on (document_id)`).
- `markPage` writes `marked_on` as the browser's day, and on conflict changes it only when `state` changes.
- `updateDocument` with `lastPage` also sets `read_at = now()`. The reading screen sends the current page once on opening, through the existing 2-second wait, for PDFs and class notes.

- [ ] **Step 1:** Write failing database tests: `listLibrary` returns two subjects' documents and nothing of another owner's; `lastNote` prefers the page being read; sending the same Got it on a later day keeps the first day; going from Look again to Got it takes the new day; `lastPage` sets `read_at`, and a rename doesn't.
- [ ] **Step 2:** Run `npm run test:db -- queries changes actions`. Expected: FAIL on the new tests only.
- [ ] **Step 3:** Implement. Mark the query `shortcut: every document and mark at once, page it if a person's Library grows past a few thousand marks`. Run again. Expected: PASS.
- [ ] **Step 4:** Commit three times: mark dates, reading dates, the query.

### Task 4: Subject icons

**Files:** Create `src/lib/subject-icons.ts`, `src/components/library/subject-icon.tsx`. Modify `types.ts` (`Subject.icon: SubjectIcon`), `schemas.ts`, `queries.ts`, `src/actions/subjects.ts`, `subject-list.tsx`. Test: `tests/db/actions.test.ts`, `tests/e2e/library.spec.ts`.

**Produces:** `SUBJECT_ICONS`, a readonly list: `book-open, calculator, sigma, flask-conical, atom, dna, leaf, heart-pulse, brain, code, cpu, globe, landmark, scale, languages, music, palette, briefcase`. `type SubjectIcon = (typeof SUBJECT_ICONS)[number]`. `<SubjectGlyph icon size />`.

- [ ] **Step 1:** Write failing tests: `createSubject` and `updateSubject` save an icon and refuse `"skull"`; a stored name that isn't in the list reads back as `book-open`. In the browser: choose Code by keyboard in the form, save, reopen Edit, and it is still chosen.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the picker in `SubjectFields` as a radio group labelled "Icon", 44px cells, each with a plain name ("Flask", "Scales") for screen readers, selected in `--accent`. Run again. Expected: PASS. Commit.

### Task 5: Page pictures

**Files:** Create `src/lib/page-pictures.ts`, `src/components/library/page-picture.tsx`. Modify `src/lib/pdf-files.ts`, `src/lib/uploads.ts`, `src/components/study/study.tsx`, `src/components/library/import-dialog.tsx`. Test: `tests/unit/pdf-files.test.ts`, `tests/e2e/reading.spec.ts`, `tests/e2e/import.spec.ts`.

**Produces:**

```ts
export function shrink(canvas: HTMLCanvasElement): Promise<Blob | null>; // 400px wide, JPEG at 0.8
export function keepPicture(documentId: string, userId: string, page: number, picture: Blob): Promise<void>;
export function loadPicture(documentId: string, userId: string): Promise<{ page: number; file: Blob } | null>;
```

- One picture for each document, the page where reading stopped, in the same cache as the PDF under `/pdfs/<id>/picture` with the page in an `x-page` header. `forgetPdf` deletes both.
- `checkPdf` also answers `picture: Blob | null` of page 1, kept when the upload finishes. The reading screen keeps a new one when its page is saved, from the canvas already drawn, and skips it if that page isn't drawn.
- `<PagePicture owner doc width />` shows the picture, or a plain page: white with grey lines for a PDF, ruled for a class note. It revokes its blob address when it goes.

- [ ] **Step 1:** Write failing tests: `forgetPdf` removes the picture too; `forgetPdfs` leaves no picture; importing a PDF keeps a picture of page 1; reading on to page 3 replaces it with page 3; a browser without a cache shows the plain page and no error.
- [ ] **Step 2:** Run them, see them fail, implement, see them pass. Commit the storage, the import and the reading parts separately.

### Task 6: The notebook shelf

**Files:** Create `src/lib/shelf.ts`, `src/components/library/shelf.tsx`, `src/components/library/library.tsx`. Modify `page.tsx` and `loading.tsx` in `(library)`, `frame.tsx`, `subject-list.tsx` (`SubjectList` goes, `NewSubject` and `SubjectHeading` stay), `document-list.tsx`, `opening.ts`, `globals.css`, `tour.tsx`. Test: `tests/unit/shelf.test.ts`, `tests/e2e/shelf.spec.ts`, and the changed parts of `library`, `motion`, `search` and `tour` specs.

**Produces:**

```ts
// shelf.ts
export function nearest(scrollLeft: number, slot: number, count: number): number;
export function pose(distance: number, slot: number): { x: number; turn: number; scale: number; layer: number };
export function thrown(scrollLeft: number, speed: number, slot: number, count: number): number; // where a drag lands

// opening.ts: what this tab read or marked, shown over older data from the server until newer data arrives
export function carry(doc: { id: string; lastPage: number; marks: DatedMark[] }, saving: Promise<unknown>): void;
export function carried(): ReadonlyMap<string, { lastPage: number; marks: DatedMark[] }>;
export function settled(): Promise<void>; // once everything carried has been saved
export function putDown(): void;

// library.tsx
export function Library(props: { owner: string; subjects: Subject[]; docs: LibraryDoc[]; initial: string }): ReactNode;
```

`pose` uses the drawing's numbers: 34 degrees, scale 1.14, 30% closer, with `t` limited to -1 to 1. `thrown` uses `scrollLeft - speed * 160`.

- [ ] **Step 1:** Write failing unit tests: `pose(0, 156)` is `{ x: 0, turn: 0, scale: 1.14, layer: 200 }`; `pose(1, 156)` turns -34 at scale 1 and `pose(-1, 156)` turns 34; `nearest` stays within 0 and `count - 1` past either end; a fast drag lands further than a slow one.
- [ ] **Step 2:** Write the failing `shelf.spec.ts`, each with 12 subjects:
  - Next, a click, a swipe, a 300px drag, End and Home each land on the right subject, which has `aria-current`, its documents shown and `?s=` in the address.
  - Tab enters the shelf once and the next Tab leaves it.
  - Three steps along the shelf, then the browser's Back, leaves the Library.
  - A held answer to `/?s=` requests doesn't delay switching, since none is sent.
  - Opening `/` shows the subject read last. Opening `?s=` with a stranger's id does the same.
  - Creating a subject goes to it. Deleting the chosen one focuses its neighbour.
  - With reduced motion nothing turns or glides. At 375px nothing scrolls sideways except the shelf.
  - **Review Focus 1:** hold `/api/changes`, press G, go to the Library at once: the strip and page number already show it, and after the answer they stay.
- [ ] **Step 3:** Run both. Expected: FAIL.
- [ ] **Step 4:** Implement. `nav[aria-label="Subjects"]` holds links `/?s=id` with a roving Tab stop. A plain click is handled in the browser with `history.replaceState`, and a click with Cmd or Ctrl stays a normal link. Selection follows `scrollend`, or 120 ms without scrolling where that is missing. On opening after reading, wait for `settled()`, call `router.refresh()`, then `putDown()` when the new data arrives.
- [ ] **Step 5:** `LibraryFrame` loses its side column. The page background takes the chosen subject's tint through `--hue` and `--strength`, from the theme's own lightness so text keeps 4.5 to 1. `loading.tsx` copies the new heights with a flat shelf.
- [ ] **Step 6:** Run `npm run test:e2e -- shelf library motion search tour looks`. Expected: PASS. Commit the sums, the query's use, the shelf, its motion, the tint and the loading screen separately.

### Task 7: The Today panel and the document list

**Files:** Create `src/components/library/today-panel.tsx`. Modify `library.tsx`, `document-list.tsx`, `subject-list.tsx`, `src/lib/dates.ts`, `loading.tsx`, `tour.tsx`. Test: `tests/unit/dates.test.ts`, `tests/e2e/today.spec.ts`, `tests/e2e/looks.spec.ts`.

**Consumes:** `studyPlan`, `tally`, `pickUp`, `PagePicture`, `Library`.

- [ ] **Step 1:** Write the failing `today.spec.ts`:
  - Each row of the spec's 4.2 table shows its own words, with the browser's clock fixed at 2 January 2027.
  - Keep reading opens the document on its page. Add a date opens the subject form.
  - The line is drawn when the last note is on the pictured page, and isn't when it is on another page or below 1060px wide.
  - A subject with no documents shows the import area and no panel.
  - Moving to another notebook changes the panel and leaves focus on the shelf.
  - 9 documents show 4, and Show all 9 shows the rest and moves focus to the fifth.
- [ ] **Step 2:** Run it. Expected: FAIL. Implement from the drawing. `HighlightLayer` draws the note's colour on the picture. Document rows keep their links, menus, `UploadRow`, drop area and `useSlide`. Run again. Expected: PASS.
- [ ] **Step 3:** Add a walkthrough step for the panel. Run `npm run test:e2e -- today looks tour import library`. Look at every screenshot in both themes and both sizes. Commit the panel, the exam plan, the line, the rows and the walkthrough separately.

### Task 8: Hide meanings

**Files:** Modify `study.tsx`, `note-list.tsx`, `keyword-list.tsx`, `tour.tsx`. Test: `tests/e2e/hide.spec.ts`.

**Produces:** both lists take `covered: (note: Note) => boolean` and `onUncover: (id: string) => void`.

- [ ] **Step 1:** Write the failing test: Hide meanings swaps every written meaning for **Show meaning**, in highlights and keywords; its text isn't in the page at all; pressing one shows only that one and puts focus in it; a note without a meaning stays open; a keyword added and explained while hidden isn't covered while it is typed; Show all brings everything back; a search result's note arrives uncovered; a reload starts uncovered.
- [ ] **Step 2:** Run, see it fail, implement, see it pass. Add the walkthrough step. Commit.

### Task 9: Lock in mode

**Files:** Create `src/lib/focus-session.ts`, `src/components/study/lock-in.tsx`. Modify `study.tsx`, `frame.tsx`, `globals.css`, `tour.tsx`. Test: `tests/unit/focus-session.test.ts`, `tests/e2e/lock-in.spec.ts`.

**Produces:**

```ts
export type FocusSession = { documentId: string; minutes: 15 | 25 | 50; endsAt: number; got: number[]; explained: string[] };
export function startSession(owner: string, session: FocusSession): void;
export function currentSession(owner: string, documentId: string, now: number): FocusSession | null; // null, and cleared, once over
export function endSession(owner: string): void;
export function clock(msLeft: number): string;                                  // 1_499_000 gives "24:59"
export function finished(session: FocusSession, got: number[], explained: string[]): { pages: number; notes: number };
```

It is kept in localStorage as `lockin-focus:<owner>`. `got` and `explained` are what was already done at the start, so `finished` counts only what is new. Signing out removes it.

- [ ] **Step 1:** Write failing unit tests for `clock` (also 0 and negative give `"0:00"`), `finished` (a page unmarked and marked again doesn't count), a session for another document or owner, and broken stored text, which gives null.
- [ ] **Step 2:** Write the failing browser test with a controlled clock: starting hides search, theme, streak and the Library link; a reload keeps the time; at the end the dialog says "25 minutes. 1 page got it, 1 note explained."; Stop early says the minutes really spent; Go again restarts; a keyboard can do all of it; the time isn't announced each second. **Review Focus 4:** with `/api/changes` failing, "Not saved yet. Retrying" stays visible.
- [ ] **Step 3:** Run, see them fail. Implement: hidden header parts carry `data-quiet`, and one rule in `globals.css` hides them while `[data-locked]` is on the page. Work out the time left from `endsAt` on each tick and when the tab comes back. Run again. Expected: PASS. Add the walkthrough step. Commit the sums, the mode and the result separately.

### Task 10: Release 1

- [ ] **Step 1:** Run lint, typecheck, unit, database and every browser test. Report the real counts.
- [ ] **Step 2:** Run `/security-review` on the branch and `npm audit`. List what they find.
- [ ] **Step 3:** Update the README's features and its five screenshots, with made-up data. Commit.
- [ ] **Step 4:** Show Kent the finished app on this Mac, in both themes and at phone width. **Ask Kent** to run the migration on the real branch, then to push. Migrate first, since the new app needs the new columns and the old app doesn't mind them.
- [ ] **Step 5:** Check the live site's public pages and ask Kent to try the signed-in ones.

---

# Release 2: page summaries, boxes, study sheet

### Task 11: Page summary

**Files:** Create `src/components/study/page-summary.tsx`. Modify `types.ts`, `limits.ts` (`MAX_SUMMARY = 500`), `schemas.ts`, `changes.ts`, `outbox.ts`, `apply-pending.ts`, `queries.ts`, `save-status.tsx`, `src/actions/search.ts`, `search-box.tsx`, `study.tsx`, `tour.tsx`. Test: `tests/unit/{outbox,apply-pending,changes}.test.ts`, `tests/db/{changes,search,queries}.test.ts`, `tests/e2e/summary.spec.ts`.

**Produces:**

```ts
export type Summary = { page: number; body: string };            // StudyData gains summaries: Summary[]
// Change gains:
| { type: "saveSummary"; documentId: string; page: number; body: string }   // empty body deletes it
// Hit becomes:
{ noteId: string | null; page: number | null; documentId; documentTitle; term; meaning }  // a summary has no noteId
```

- [ ] **Step 1:** Write failing unit and database tests: the queue keeps only the newest text for a page; a queued summary survives a reload of the queue; another person's document answers "gone"; a page past the end is refused; an empty or blank body deletes the row; writing one records the study day and deleting one doesn't; search finds a summary and never another person's.
- [ ] **Step 2:** Write the failing browser test: the field follows the page; **Review Focus 2:** with the cursor in the field for page 1, scrolling the PDF to page 3 and typing on changes page 1 only, and leaving the field moves it to page 3; a reload keeps the words; a search result opens that page through `#page-3`; a refused summary can be copied from the save status, as a note can.
- [ ] **Step 3:** Run, see them fail, implement, see them pass. Add the walkthrough step. Commit the saving, the field and the search separately.

### Task 12: Box a diagram

**Files:** Create `src/components/study/box-layer.tsx`. Modify `types.ts` (`Note.boxed: boolean`), `schemas.ts`, `changes.ts`, `queries.ts`, `anchor.ts`, `highlight-layer.tsx`, `pdf-side.tsx`, `pdf-pane.tsx`, `study.tsx`, `tour.tsx`. Test: `tests/unit/{anchor,changes}.test.ts`, `tests/db/changes.test.ts`, `tests/e2e/box.spec.ts`.

**Produces:**

```ts
export const MIN_BOX = 0.02;
export function boxFrom(a: Point, b: Point, page: Box): Rect | null;          // any direction, kept on the page, null if too small
export function nudge(rect: Rect, key: string, resize: boolean): Rect;        // 1% a press, never off the page
export function hitAt(notes: Note[], x: number, y: number): Note | undefined; // the smallest one under the point
```

- [ ] **Step 1:** Write failing tests: a drag up and to the left gives the same box as down and to the right; a drag past the edge stops at it; a 1% drag gives null; a highlight inside a box is the one a click picks; `boxed` with no or two rects is refused. **Review Focus 3:** a `saveNote` without `boxed` is accepted as false, and saving over a boxed note without it leaves it boxed.
- [ ] **Step 2:** Write the failing browser test: Box, drag on a page, and a note "Diagram, page 1" appears with the cursor in its meaning; it is drawn as an outline that stays on the figure when zoomed; delete and Undo bring it back as a box; Enter, arrows, Shift and arrows, Enter does it by keyboard, and Esc cancels; a finger draws a box without scrolling the page; it works on a scanned PDF; G and L do nothing while drawing.
- [ ] **Step 3:** Run, see them fail. Implement: `boxed` is written only when the note is made. The outline uses the light theme's `--fill`, since the page stays white. The scanned PDF's message now reads "This PDF is a scan, so its text can't be selected. You can still mark pages, box a part of a page and add keywords." Run again. Expected: PASS. Add the walkthrough step. Commit the sums, the saving, the drawing and the keyboard separately.

### Task 13: Study sheet

**Files:** Create `src/lib/sheet.ts`, `src/lib/box-picture.ts`, `src/components/sheet/sheet.tsx`, `src/app/(app)/d/[id]/sheet/page.tsx`. Modify `study.tsx`, `globals.css` (one print rule), `tour.tsx`. Test: `tests/unit/sheet.test.ts`, `tests/e2e/sheet.spec.ts`.

**Consumes:** `getStudy`, `applyPending`, `loadPdf`, `Summary`, `Note.boxed`.

**Produces:**

```ts
export function sheetPages(data: StudyData): { page: number; summary: string | null; notes: Note[] }[]; // only pages with something
export function drawBox(pdf: Pdf, page: number, rect: Rect, width: number): Promise<Blob>;
```

- [ ] **Step 1:** Write failing tests: pages come in order and empty ones are left out; a page with only a summary appears; keywords aren't under any page. In the browser: the sheet shows a summary, a highlight, a box's picture and a keyword; a note without a meaning has a line to write on; words typed just before opening it, still being saved, are there; another person's document says "This document was deleted."; a document with nothing written says what to do; in the dark theme `page.pdf()` still gives a white page with no buttons or header on it.
- [ ] **Step 2:** Run, see them fail. Implement: the PDF loads only when there is a box. Print waits until its pictures are ready, and a picture that can't be made leaves the note without one. Run again. Expected: PASS. Add the walkthrough step. Commit the sums, the page and the pictures separately.

### Task 14: Release 2

- [ ] Repeat Task 10's steps 1, 2, 3 and 5. Step 4 needs only the push, since the migration already ran. Then update the spec's status line and offer Kent a cleanup only if something new has piled up.
