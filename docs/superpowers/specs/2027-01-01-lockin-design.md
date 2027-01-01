# Lockin design

Date: 1 January 2027
Status: reviewed once, then revised for Kent's feedback: no Supabase, page buttons beside the page, and motion like
Stillwater. Approved by Kent on 1 January 2027, including Neon and the six new packages. Nothing is built yet.
Screens: `docs/final.html` is the clickable mockup of this document.

## 1. Why this exists

Kent studies in two ways. He imports a PDF, highlights it and writes what each part means in his own
words. When there is no PDF, he types keywords in class and explains them later. He then reviews from
those notes before an exam.

Today those steps live in different places, and it is hard to see how much of a PDF is still
unstudied. Lockin keeps the reading, the explaining and the reviewing on one screen.

**It works if** Kent can take a real lecture PDF from import to reviewed without leaving the app, and
can see at any moment which pages he has not studied.

### What Kent decided

- The PDF comes first. He highlights and writes the meaning or his own understanding.
- Class keywords are the second way in, for lessons with no PDF.
- He studies the entire PDF, not only the highlighted parts.
- The feel is NotebookLM and Notion. The first two designs (plaid notebook, wool thread) were rejected.
- The layout is side by side: PDF on the left, notes on the right.
- Notes live in an online account.
- No AI generated quizzes.
- No Supabase. The replacement must be free.
- His PDFs have selectable text, so scanned pages stay last.
- The page buttons sit next to the page, and marking pages must not need the mouse.
- Motion should feel as smooth as Stillwater, above all when a PDF loads and while reading.
- A subject can have any colour, picked by dragging on a palette. Three were too few.
- Buttons, document types and menus carry icons.
- There is a profile page with a study streak, shown as small flames that light up.
- The whole app has smooth transitions, above all while something loads.

### What Claude proposed, and Kent can still change

- Review cards made from his own notes take the place of quizzes.
- Pages are marked by hand as "Got it" or "Look again", which fills the page strip.
- Every other choice labelled "my call" below.

## 2. Goals, non-goals and anti-goals

**Goals**

1. Import a PDF and highlight it on a laptop or a phone.
2. Attach an explanation to any highlight, with a dictionary meaning as an optional starting point.
3. Capture class keywords as fast as typing a word and pressing Enter.
4. Review highlights and keywords as cards, with the hard ones coming back sooner.
5. Show progress across every page of the PDF.
6. Never lose a note.

**Non-goals for this version**

- AI of any kind. No file or note is sent to an AI service.
- Sharing, group study and comments.
- Classmates signing up. Kent is the only user for now, my call. Section 9 lists what opening it needs.
- Highlighting scanned PDFs. They open, but text recognition is stage 3 with its own design.
- Working fully offline, native mobile apps, drawing on the PDF, editing the PDF, exporting notes.

**Anti-goals: it has failed if**

- It feels like a decorated text editor instead of a place to study.
- Adding a keyword in class takes more than one line and one key.
- A note disappears because of a bad connection.
- One person can ever open another person's file.

## 3. Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| Question bank: AI writes and saves questions for each page | Full coverage, but costs money and sends PDFs to an AI provider | Dropped. Kent removed AI quizzes |
| Fresh AI quiz every time | Varied questions, but a wait and a cost on each quiz | Dropped for the same reason |
| On your device only | Simplest and most private, but no sync, and clearing the browser deletes everything | Not chosen |
| **Online account, no AI** | Needs sign-in, a database and file storage. Notes are safe and match on every device | **Chosen by Kent** |

## 4. Words used in this document

- **Subject:** a class, such as Operating systems. Has a colour and an optional exam date.
- **Document:** one item inside a subject. Either a PDF or a class note, which has no file.
- **Note:** a term plus its meaning. A highlight is a note with a position in a PDF. A keyword is a note
  without one. They are the same thing in the database, so both can be reviewed.
- **Page mark:** "Got it" or "Look again" on one page of a PDF.

## 5. Screens

Every screen has light and dark themes and works at 375px wide.

### 5.1 Sign in

Name, one line saying what the app does, and "Continue with Google". Google is the only sign-in, as in
SantaCircle. A failed sign-in shows "Google sign-in didn't finish. Try again."

### 5.2 Library (home)

- **Left column:** subjects with their colour, and "New subject".
- **Top bar:** the theme button, then the streak and the person's initial, which open the profile (5.7).
- **Subject colour:** a palette to drag on. Left and right is the hue, up and down is the strength, down to
  grey. The app sets the lightness for each theme, so every choice stays soft. Two small previews show light
  and dark. A new subject starts on a hue far from the ones in use.
- **Main area:** the chosen subject's name, its exam countdown if a date is set, then its documents.
  Each PDF row shows its page strip in miniature and "9 of 24 pages". Each class note row shows how many
  keywords still need explaining.
- **Actions:** "Import PDF", "New class note", and "Review 6 due", which covers the whole subject.
- The due count and exam countdown are counted in the browser, which knows the local date.
- **Search:** one field that finds text in terms and meanings across every subject. A result opens its
  document at that note.
- **Subjects and documents** can be renamed and deleted from a small menu. A document can move to another
  subject.
- **Empty states:** no subjects shows "Add your first subject". An empty subject shows the import drop area.
- **Phone:** subjects become a row that scrolls sideways above the list.

### 5.3 Import

1. Choose a PDF or drop it anywhere on the Library.
2. The browser checks it before uploading: it is a PDF, it is 50 MB or less, it opens without a password.
3. A row appears at once with a progress bar and "Cancel".
4. When it finishes, the Study screen opens on page 1. The title starts as the file name.

| Problem | What the person reads |
|---|---|
| Not a PDF | "That file isn't a PDF. Export it as a PDF, then import it." |
| Over 50 MB | "This PDF is 72 MB. The limit is 50 MB. Try compressing or splitting it." |
| Needs a password | "This PDF is locked. Save a copy without the password, then import it." |
| Damaged | "This PDF couldn't be opened. Try downloading it again." |
| Upload stops | "Upload stopped. Try again." The row stays, with Try again and Delete. Trying again starts from zero |
| Over the app's own 4 GB total | "You've used 3.9 of 4 GB. Delete a PDF you no longer need, then import this one." |

### 5.4 Study

The main screen. Two equal panes, with subjects in a slim rail on the far left.

**Left pane: the PDF**

- **Page strip** at the top, one bar per page. Full means Got it, half means Look again, empty means not
  marked. The outline shows the current page. Dragging or clicking moves to a page. It is a single slider
  for keyboards and screen readers, so a long PDF is not hundreds of tab stops. When bars would be narrower than
  6px, each bar stands for an equal group of pages and fills by the share marked. My call.
- Pages scroll continuously. Only pages near the view are drawn, so long files stay quick.
- Zoom in, zoom out and fit to width. The app remembers the last page for each document.
- **Look again** and **Got it** sit at the end of each page, right where reading it finishes. Clicking the active
  one clears it.
- **No mouse needed:** with the PDF in focus, G marks Got it and L marks Look again, then the view glides to the
  next page. Opening a PDF puts it in focus, and arrow keys, Space and Page Down scroll it. Esc in a note returns
  to the PDF. The keys do nothing while typing a note. The current page shows them on its buttons.
- The PDF page stays white in dark mode so figures keep their colours. This is my call.

**Highlighting**

1. Select text. A small bar appears with three colours and "Explain".
2. A colour saves the highlight. "Explain" saves it in the last used colour and moves the cursor to its
   meaning on the right.
3. If one word is selected, the bar also shows its dictionary meaning with "Use this".
4. Selecting across two pages keeps only the part on the first page.
5. Clicking a highlight shows its note. Clicking a note's term scrolls to its highlight.

**Right pane: Notes**

- One entry per highlight, in page order: the term in its colour, the meaning, and the page number.
- The meaning is a plain text box that grows. An empty one reads "Write what you understood".
- Below them, **Class keywords** for this document. Type a word and press Enter, and the field is ready
  for the next one. A count shows how many still need explaining.
- Each note can change colour or be deleted. Deleting shows "Note deleted" with **Undo** for 8 seconds.
- On phones, the colour and delete buttons show only on the note being edited.
- The header shows Saving, Saved, or "Not saved yet. Retrying".

**Right pane: Review** (see 5.6)

**Phone:** one pane at a time, with PDF, Notes and Review in a bottom bar.

**Scanned PDF:** if no page has selectable text, a line reads "This PDF is a scan, so its text can't be
selected. You can still mark pages and add keywords."

### 5.5 Class note

The Study screen without a PDF: one centred column holding the title, the date, and the keyword list. The
input is focused on open. Review works the same way.

### 5.6 Review

- **Cards** are every note that has a meaning. Notes without one are left out and counted: "2 still need
  explaining".
- **Choose** Due or All. All is for the night before the exam.
- **One card at a time.** It shows the term and its page. The person says the meaning to themselves,
  presses "Show my note", then chooses **Not yet** or **Knew it**.
- Starting a review from a PDF hides the PDF, so the answer isn't in view. Showing the note brings it back
  at the right page.
- **Not yet** puts the card at the end of this session, and it is due again the next day.
- **Knew it** moves it one step further: 1, 3, 7, then 14 days.
- In All, "Knew it" on a card that isn't due leaves its date alone, so cramming doesn't disturb the
  schedule. "Not yet" always counts.
- Leaving midway keeps every answer already given.
- **End:** "12 cards done. 3 you missed come back tomorrow." The number counts only cards missed in this session.
- **Nothing due:** "Nothing due today. Next cards on 4 January." with "Review all anyway".
- **Keys:** Space shows the note, 1 is Not yet, 2 is Knew it.

### 5.7 Profile

- **Top:** back to the Library, the person's initial and name, and "Sign out".
- **Streak:** the current run of days, the longest run, and a small flame for each day of the last 12 weeks,
  lit on the days studied.
- **Totals:** notes explained, pages marked "Got it", pages to look at again.
- **What counts as a study day:** saving a note or marking a page. Opening the app does not count.
- A streak stays alive until a whole day is missed, so it still shows before today's first note.

## 6. Look and motion

**Direction:** neutral paper and ink, one soft sky accent, pastel highlights. The content supplies the
colour. The page strip is the one bold element.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--bg` | `#eff0ee` | `#141716` | App background |
| `--surface` | `#ffffff` | `#1c1f1e` | Panes |
| `--sunk` | `#f6f7f5` | `#232726` | Behind the PDF, inputs |
| `--text` | `#1b1d1c` | `#eceeea` | Text, main buttons |
| `--muted` | `#5f6562` | `#a2a9a5` | Secondary text, input outlines |
| `--border` | `#dfe2de` | `#343a37` | Dividers and pane edges |
| `--accent` | `#cfe2f4` | `#2f4659` | What is selected |
| `--fill` | `#5688b5` | `#86b2d8` | Page strip |
| `--danger` | `#a8443b` | `#e59a92` | Delete, errors |
| Highlights | `#fbe9a6` `#cfe2f4` `#f6d5d8` | same on the PDF, deeper in notes | Three highlight colours |

- **Subject colours:** a hue and a strength, with the lightness fixed per theme. Highlights stay at three.
- **Icons:** `lucide-react`, line style. Main buttons keep their words.
- **Type:** Onest only. Body 15px, titles 17 to 28px, small text 13px. Weight makes the hierarchy.
- **Space:** 4, 8, 12, 16, 24, 32, 48. **Corners:** 10px on buttons and inputs, 12px on cards, 18px on panes,
  24px on dialogs.
- **Motion:** see 6.1.
- **Theme:** follows the system, with a remembered toggle and no flash on load.
- **Avoid:** handwriting fonts, paper textures, ruled lines, gradients (the colour palette itself is the exception), emoji, all-caps labels.
- **Accessibility:** WCAG 2.2 AA. Marks differ by height as well as colour. Highlight colours have names.
  Targets are at least 44px on phones.

### 6.1 Motion

It borrows Stillwater's recipe: one curve, `cubic-bezier(0.22, 1, 0.36, 1)`, things rise into place, items follow
each other closely, and nothing bounces.

**Four signature moments**

| Moment | What happens | Time |
|---|---|---|
| Opening a PDF | Each page starts as lines of dots, like Stillwater's koi, and settles into the real page, nearest page first. The strip fills from left to right | 640 ms, then as fast as pages draw |
| Marking a page | Its bar fills. With G or L, the view also glides to the next page | 500 ms |
| Highlighting | The colour sweeps across the words like a marker, and the note rises in on the right | 420 ms |
| The streak | On the profile, the studied days' flames light one after another, and today's flickers. The day's first saved note lights the flame in the top bar | 460 ms each, 16 ms apart |

**Quiet feedback everywhere else**

- **Loading:** waiting blocks appear only after 150 ms and breathe in a slow wave, then the real content takes their
  place with a cross-fade. Nothing jumps.
- **Changing page:** the old screen fades out and the new one rises in. The flame and the initial travel from the top
  bar to the profile and back.
- **Changing subject:** the highlight slides to the chosen subject and its documents rise in.
- **Lists:** a new row rises in, a moved or deleted one fades out, and the rest close the gap.
- **Menus and messages** rise in and fade out. Numbers on the profile count up.
- Screens and panes rise 18px and fade in over 640 ms, 80 ms apart. Notes follow 60 ms apart.
- Dialogs open in 460 ms and close in 220 ms. Switching theme cross-fades in 520 ms.
- On a review card, the PDF rises back in beside the answer.
- Uploading fills the new row's page strip from left to right as the file goes up. It shows real progress.

**Rules**

- Dots show only while a page isn't ready. A page that is ready within 150 ms appears without them, so motion never
  makes Kent wait.
- Jumps of up to about one and a half screens glide. Longer ones go straight there.
- Scrolling itself is left to the browser. No smooth-scroll library.
- Entrances play once for each document opened, not on every click.
- A transition never blocks a click, and a new one replaces one still running.
- Reduced motion turns all of it off, and pages and notes simply appear.
- It is all plain CSS and browser features, as in Stillwater. The Motion package isn't needed.

## 7. Architecture

```
Browser                              Next.js on the server            Neon
-------                              ---------------------            ----
Study, Library, Review   --------->  Server components    --------->  Postgres (row security)
  subjects, documents    --------->  Server actions (zod) --------->  Postgres
  notes, marks, cards    --------->  /api/changes (zod)  ---------->  Postgres
  look up a word         --------->  /api/define  ------------------> dictionaryapi.dev
  ask for a PDF link     --------->  Server action, short-lived link
  PDF upload, download   ---- using that link -------------------->  Private file storage
  react-pdf draws pages
```

**Stack, my call:** Next.js App Router, React, strict TypeScript, Tailwind and zod at the versions SantaCircle uses
or newer patches, with **Neon** for the database, sign-in and files. The app itself runs on Vercel's free plan.

**Why Neon replaces Supabase**

| Option | Free plan | Verdict |
|---|---|---|
| **Neon** | 1 GB database, 5 GB files, sign-in included, 5 GB of downloads a month, no card. It sleeps after 5 idle minutes and wakes on the next request | **My pick.** One service does all three jobs, and it is still Postgres |
| Cloudflare D1 and R2 | 5 GB database, 10 GB files, free downloads | More room, but sign-in has to be added separately, and extra file storage is billed |
| Convex | 0.5 GB database, 1 GB files, 1 GB of downloads a month | Too few downloads for PDFs |
| Firebase | File storage needs the pay-as-you-go plan | Needs a card |

**New packages that need Kent's OK**

| Package | Why |
|---|---|
| `react-pdf` 11.1.0 | Draws pages and selectable text with Mozilla's PDF.js. Browsers can show a PDF alone, but the app couldn't read a selection or place a highlight |
| `@neon/auth` | Neon's Google sign-in for Next.js |
| `@neondatabase/serverless` 1.2.2 | Talks to the database |
| `@aws-sdk/client-s3`, `@aws-sdk/s3-presigned-post`, `@aws-sdk/s3-request-presigner` 3.1200.0 | Neon's documented way to make upload and download links. They stay on the server |

**Why PDFs use links:** Neon's storage key can open every file, so it never leaves the server. The server checks who
is signed in, then gives the browser a link for one file. The upload link also carries the 50 MB and PDF-only
rules, and Neon enforces them. The browser security policy allows one extra address: this project's Neon storage.
Upload progress and Cancel use the browser's own `XMLHttpRequest`.

**Reused from SantaCircle, copied and adapted:** action result type, theme script and toggle, buttons, fields,
toast, and the test setup. **From Stillwater:** the motion timings and the dialog that animates closed.

### Units

| Unit | Does | Depends on |
|---|---|---|
| `pdf-pane` | Draws pages, reports selections and the current page | react-pdf |
| `highlight-layer` | Draws saved highlights over a page | Notes for that page |
| `lib/anchor` | Turns a selection into page fractions and back | Nothing |
| `page-strip` | Shows and changes the current page | Page marks |
| `note-list` | Edits notes and keywords | `use-autosave` |
| `use-autosave` | Queues every change locally, sends, retries | `/api/changes` |
| `lib/pdf-files` | Checks, uploads, opens and caches PDFs | Link actions |
| `review-session` | Runs one set of cards | `lib/schedule` |
| `lib/schedule` | Works out the next step and date | Nothing |

`lib/anchor` and `lib/schedule` are plain functions, so they are tested without a browser.

### Server actions

`createSubject`, `updateSubject`, `deleteSubject`, `createClassNote`, `startUpload`, `finishUpload`,
`openPdf`, `updateDocument` (title, subject, last page), `deleteDocument`. Each one checks the session,
validates with zod, and returns SantaCircle's `ActionResult`.

### `/api/changes`

Takes one change: save a note, delete a note, mark a page, or grade a card. It is a route instead of a server
action because server actions run one at a time in a browser tab, so one stuck save would hold up everything
else. It checks the session, the request's origin and the zod schema. Each request gives up after 10 seconds.
Every change holds the final value, not "add one", so sending it twice is safe. Undo saves the note again.

## 8. Data

Every table has a required `owner`, the signed-in user's id from Neon's sign-in.

**subjects:** `id`, `name` (1 to 60 characters), `hue` (0 to 359), `strength` (0 to 100), `exam_on` date or null, `created_at`.

**documents:** `id`, `subject_id`, `title` (1 to 120), `file_path` or null, `page_count` or null, `file_size` or
null, `ready` default true, `last_page` default 1, `created_at`. A null `file_path` means a class note. The three PDF
fields are all set or all null. `ready` is false until an upload finishes.

**notes:** `id`, `document_id`, `term` (1 to 1000), `meaning` (0 to 4000, default empty), `color` (one of 3),
`page` or null, `rects` jsonb or null, `step` 0 to 4 default 0, `due_on` date or null, `created_at`,
`updated_at`. `page` and `rects` are both set or both null.

**page_marks:** `document_id`, `page`, `state` (`got_it` or `look_again`). Key is document plus page. An
unmarked page has no row.

**study_days:** `owner`, `day`. Key is both. One row for each day with a saved note or a marked page, by the
date in the browser. The app can add and read rows, not change or delete them.

- **Highlight position:** `rects` is a list of up to 50 boxes, each `x`, `y`, `w`, `h` from 0 to 1 as a share
  of the page. It stays correct at any zoom or screen size.
- **Deleting:** a subject removes its documents, and a document removes its notes and marks.
- **Note ids** are made in the browser, so saving twice after a dropped connection never creates a copy.
- **Same owner all the way down:** foreign keys include `owner`, so a note can't point at someone else's
  document.
- **File storage:** private bucket `pdfs`, path `{owner}/{document_id}.pdf`. Only the app's own address may use it
  from a browser.

### Main flows

- **Import:** check in the browser. `startUpload` checks the 4 GB total, creates the row with `ready` false and
  returns an upload link. The browser uploads. `finishUpload` confirms the file is there, records its real size
  and sets `ready`. The row exists before the file, so closing the tab midway never leaves a hidden file.
- **Delete a document, or cancel an import:** remove the file first, then the row. If removing the file fails,
  the row stays and the person can try again.
- **Delete a subject:** the same for each of its documents, then the subject.
- **Open a PDF:** `openPdf` returns a link that works for one hour. The browser then keeps the file in its own
  cache, since an imported PDF never changes, so reopening it doesn't download it again.
- **Autosave:** every change (text, highlight, keyword, delete, page mark, card answer) goes into a queue in the
  browser's local storage first, then to the server in order. Typing waits 600 ms. Failures retry after 2, 5
  and 15 seconds, then whenever the connection returns. The queue also sends when the app is next opened.
- **Sign out** waits for the queue. If it can't be sent, it warns "3 changes aren't saved yet" before leaving.
  Signing out then clears the queue and the cached PDFs from that browser.
- **Two devices:** the latest save wins for each note. My call, since one person rarely types in two places.
- **Today's date** comes from the browser, because the server may be in another time zone. The server
  accepts it only within one day of its own date.

### Schedule

| Answer | New step | Due |
|---|---|---|
| Not yet | 0 | Tomorrow |
| Knew it, from step 0 | 1 | In 1 day |
| Knew it, from step 1 | 2 | In 3 days |
| Knew it, from step 2 | 3 | In 7 days |
| Knew it, from step 3 or 4 | 4 | In 14 days |

A note becomes due on the day its meaning is first written. Clearing the meaning takes it out of review.

## 9. Security and privacy

- **Row security on every table:** the app connects with a limited database role that can't skip it. Each request
  sets the signed-in user's id for that one transaction, and the rules only show rows with that owner. Neon's
  default owner role skips row security, so it is used for migrations only.
- **Files have no such rules in Neon,** so every link is made only after the owner check on the document's row.
  Upload links last 2 minutes and download links 1 hour.
- **Each server action checks the session itself.** The owner comes from the session, never from the browser.
- **Server-only keys:** the database address, the storage key and the sign-in cookie secret are environment
  variables without a public prefix. `.env.example` lists their names only.
- **Who can use it:** Google can sign anyone in, so the server also checks a short list of allowed emails kept in
  an environment variable. Anyone else sees "Lockin is private for now." Opening it to classmates needs a
  storage limit for each person and a "Delete my account" button. Both are left out for now.
- **Deleting an account** means deleting its files first, then its rows, then the user.
- **PDF contents are untrusted.** They are drawn on a canvas by PDF.js with scripting off, never opened as a
  web page. Notes are always shown as plain text.
- **Dictionary:** only a single selected word leaves the app, sent by the server with no user details. Letters,
  apostrophes and hyphens only, 40 characters at most, signed-in users only, 3 second limit, results cached.
  Meanings come from Wiktionary and are credited as CC BY-SA.
- **Logs** hold no note text, file names or email addresses.
- **Before release:** run `/security-review` and `npm audit`.

## 10. Known limits

- **Neon's free plan** pauses the database if more than 5 GB is downloaded in a month, until the next month. That is
  about 100 opens of a 50 MB PDF, which is why opened PDFs are cached. SantaCircle isn't affected.
- **The first request after a break is slower,** because the database has to wake. The app shows its layout at once
  and lets the content rise in when it arrives.
- **The free plan keeps only 6 hours of history** to undo a mistake in the database, and has no scheduled backups.
- **Region:** Singapore, the closest one with file storage. My call.
- **The dictionary knows everyday English, not course terms.** It explains "starvation" as a lack of food,
  not as a scheduling problem. That is why it is only a starting point.
- **Some PDFs select badly** when their hidden text is in the wrong order. The highlight still sits where it
  was drawn, and the term can be edited.

## 11. Testing

- **Unit:** schedule steps, position maths at several zooms, every input rule.
- **Database:** two users, and neither can read, change, or attach to the other's rows or files.
- **Browser:** import, highlight, explain, reload, review. Also a dropped connection during each kind of change,
  a tab closed mid-upload, all six import errors, the G, L and Esc keys, reduced motion, both themes, 375px width, and keyboard only use.
- **By hand:** one real lecture PDF of Kent's, on his laptop and his phone.

## 12. Build order

1. **Read and note:** sign-in, subjects, import, highlighting, notes, dictionary, page marks and the strip, class
   notes, autosave, search. The Review tab and the "Review 6 due" button don't appear yet.
   Done when Kent can use it for a real class.
2. **Review:** cards and the schedule.
   Done when a full PDF can go from unread to reviewed.
3. **Scanned pages:** text recognition. It gets its own short design first.

## 13. Left to the builder

File and component names, exact query shapes, how pages are kept or dropped while scrolling, the toolbar's
position on small screens, and wording not given here.

