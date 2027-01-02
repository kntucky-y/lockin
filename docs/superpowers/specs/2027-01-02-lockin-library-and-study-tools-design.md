# Lockin library and study tools design

Date: 2 January 2027
Status: approved by Kent and built, in two releases. The second adds page summaries, boxes and the study sheet.
Screens: `docs/library.html` is the approved drawing. It adds to `2027-01-01-lockin-design.md`, which still holds
for everything not changed here.

## 1. Why

The Library is mostly an empty white panel. Subject colours show only as small squares, and nothing says what to do
next. The reading screen records what Kent read, but does little to help him remember it.

**It works if** opening Lockin shows, without a click, where he stopped and how much to read today, and if one PDF can be
read, tested from memory and printed without leaving the app.

### What Kent decided

- The look: the calmed mix of "Today" and the notebook shelf, as a carousel, with the added detail.
- More notebooks must not make the shelf harder to use.
- All six ideas are in: exam plan, Lock in mode, hide meanings, study sheet, page summary, box a diagram.
- Still no AI, no quizzes, no paid service, and not the Review stage.

Everything marked "my call" can still change.

## 2. Goals and non-goals

**Goals:** the new Library, the six features, light and dark, phone first, usable by keyboard, smooth, and no new package.

**Not in this version**

- Review cards and schedules. Hide meanings keeps no score.
- A daily plan for each PDF. The plan covers a whole subject, since the exam does.
- Printing a whole subject at once. A sheet covers one document.
- Saving Lock in time to the account. It shows what was finished, then forgets it.
- Changing the order of notebooks.

## 3. Approaches considered

| Question | Options | Choice |
|---|---|---|
| Page pictures | Draw them in the Library: loads the large PDF code there, and a new device would download every PDF. Store them online: a second file for each PDF to secure and delete | **Keep a small picture in the browser when a page is imported or read.** No upload, no database change, and the Library stays light. A PDF not yet opened on a device shows a plain page there |
| Moving between notebooks | Ask the server each time, as now: a wait at every step of the carousel | **Load every subject at once** and switch in the browser. One person's rows are small |
| Pages read today | Count changes in the browser: wrong on a second device | **Save the day on each page mark** |
| A box around a diagram | A new table | **A note with one box and a `boxed` mark**, so saving, colours, undo and search already work |
| Delivery | One large release | **Two releases.** First the Library, exam plan, hide meanings and Lock in mode. Then the sheet, summaries and boxes |

## 4. Library

`docs/library.html` decides sizes, colours and timing. This section says what it can't show.

### 4.1 Today panel

- It follows the chosen notebook: the document last read in that subject. With none read yet, the newest one.
- **Heading:** "Pick up where you stopped", the title, "Page 14 of 24" and **Keep reading**. For one never opened the line is
  "Ready to read" and the button **Start reading**. A class note shows "2 to explain" and **Open notes**.
- **Picture:** the page where reading stopped. The last note joins it by the bent line only when that note is on the pictured
  page. Otherwise the note shows alone with its page number.
- **Exam:** the calendar leaf, "12 days until the exam", and today's pages.
- A subject with no documents has no Today panel. It shows the import area, as now.

### 4.2 Exam plan

- Left: pages in the subject's finished uploads that aren't marked Got it. Look again pages are still left.
- Done today: pages marked Got it today, by the browser's date.
- Today's goal: (left + done today) divided by the days until the exam, rounded up. Today counts and the exam day doesn't.
- The goal stays the same while pages are finished during the day.

| State | What it says |
|---|---|
| Pages left, exam ahead | "1 of 3 pages today" |
| Goal met | "3 of 3 pages today. Done for today." |
| Nothing left | "Every page is Got it." |
| Exam is today | "Exam today", with "5 pages left" |
| Exam has passed | "Exam was 14 January", with "5 pages left" |
| No PDFs in the subject | The exam date only, with no page count |
| No exam date | "No exam date yet", "5 pages left", and **Add a date**, which opens the subject form |

Goals over 7 show a number only, without page boxes. My call.

### 4.3 Notebook shelf

- Sideways scrolling belongs to the browser, and the middle notebook is the chosen one. Swipe, drag, click, the side buttons
  and Left, Right, Home and End all work.
- Only the chosen notebook is a Tab stop, so twenty subjects aren't twenty stops.
- The address keeps `?s=`, replaced and not added, so Back leaves the Library instead of stepping through notebooks.
- Without `?s=`, it opens on the subject read last, else the first.
- Cover: name, days left or "No exam", icon, and up to three tabs for Look again pages.
- **Icons:** one of 18 from a fixed list, picked in the subject form. Existing subjects start with an open book.

### 4.4 Documents

- The first 4 show, then "Show all 9". Each has its page picture, title, one line on its state, its strip, and what is left.
- Coming back from a document shows what was just read and marked there, even if it is still being saved.
- The menus to edit, rename, move and delete stay, though the drawing leaves them out.
- Dates keep the app's own form, "Thursday 14 January".

## 5. Study tools

### 5.1 Hide meanings

A button above the notes. Each written meaning becomes a **Show meaning** button the size of one line, and pressing it shows that
one. **Show all** turns it off. Notes with no meaning stay open for writing. It starts off each time a document opens.
Arriving from a search result shows that note's meaning.

### 5.2 Lock in mode

- **Lock in** is beside the notes' title. It offers 15, 25 or 50 minutes, starting on 25.
- The header's search, theme, streak and Library link go. What stays is the PDF, the notes, the time left, **Stop**, and the
  save status, because a note that fails to save must never be hidden.
- At the end, or on Stop, a dialog says what was finished: "25 minutes. 6 pages got it, 4 notes explained." with **Go again**
  and **Done**. With nothing marked it says "25 minutes. No pages marked this time."
- It survives a reload, since it stores the end time. It belongs to one document, and ends quietly if that one was left.
- No sound and no notifications. My call.

### 5.3 Page summary

- Above the notes of a PDF: one field, "Page 14 in your own words", up to 500 characters, saved as it is typed.
- It follows the page being read, except while the cursor is in it. Typing must never land on another page.
- Clearing it deletes it. Writing one counts as a study day. Search finds it and opens its page.

### 5.4 Box a diagram

- **Box** in the PDF's toolbar, then drag over a figure. It saves a note named "Diagram, page 14", with the cursor in its
  meaning. The name can be edited like any other note's.
- **Keyboard:** Enter on Box puts a box in the middle of the page. Arrows move it, Shift and arrows resize it, Enter saves and
  Esc cancels.
- The smallest box is 2% of the page each way. A smaller drag is dropped as a slip.
- It draws as a 2px outline, since a filled highlight would cover the figure.
- It works on scanned PDFs, which can't be highlighted at all.

### 5.5 Study sheet

- **Study sheet** opens `/d/[id]/sheet`: the title, then for each page its summary, highlights and boxed diagrams as
  pictures, then class keywords. Notes with no meaning keep a blank line to write on.
- **Print or save as PDF** opens the browser's own print window. The paper is always black on white.

## 6. Data

One migration, `0004_library_and_tools.sql`. It only adds, so the live app keeps working between the migration and the deploy.

| Where | Added |
|---|---|
| `subjects` | `icon` text, not null, default `book-open` |
| `documents` | `read_at` timestamp or null, set when the reader stays on a page |
| `page_marks` | `marked_on` date or null, changed only when the state changes |
| `notes` | `boxed` true or false, default false. A boxed note has exactly one rect. Never changed after it is made |
| `page_summaries` | New: `owner`, `document_id`, `page` 1 to 5000, `body` 1 to 500 characters. Key is document plus page. Deleted with its document |

`page_summaries` gets the same row security and rights as `page_marks`. Marks made before the migration have no day, so they
never count as today's.

## 7. Security and privacy

- Page pictures sit in the same browser cache as the PDFs. Deleting a document removes its picture, and signing out removes all.
- Summaries go through `/api/changes` with the same session, origin, owner and zod checks as notes.
- The sheet page checks the owner on the server and answers "deleted" for anyone else's document.
- No new address is contacted, and no log holds summary text.

## 8. Accessibility and motion

- Everything keeps WCAG 2.2 AA, 44px targets on phones, and a version without motion.
- The shelf keeps the name "Subjects" as a navigation area of links, with the chosen one marked current.
- The Today panel follows the notebook without moving focus.
- Lock in time is announced at the start and the end, not every second.

## 9. Left to the builder

Component names, exact wording not given here, and how the carousel detects that scrolling has settled in browsers without
`scrollend`.
