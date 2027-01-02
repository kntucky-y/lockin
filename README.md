<div align="center">
  <img src="src/app/apple-icon.png" alt="" width="72">
  <h1>Lockin</h1>
  <p>A note-taking app for school. Import a PDF, highlight it, explain it in your own words, and see which pages you still haven't studied.</p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/study-dark.png">
  <img src="docs/screenshots/study-light.png" alt="A lecture PDF on the left with three highlights, and the meaning of each one in the notes on the right" width="100%">
</picture>

## About

Reading, explaining and reviewing usually happen in different places, and it's hard to tell how much of a PDF is still unread. Lockin keeps the PDF and your notes side by side, and keeps track of every page.

It works on a laptop or a phone, in light and dark, and by keyboard alone. There is no AI in it, and your files and notes are never sent to an AI service.

**Live site:** [lockin-notebook.vercel.app](https://lockin-notebook.vercel.app). Only email addresses on the owner's list can sign in, so the pictures here show what's inside. They use made-up notes.

## What it does

### Read and explain

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/box-dark.png">
  <img src="docs/screenshots/box-light.png" alt="A box drawn around a chart in the PDF, with its explanation and a summary of the page in the notes" width="100%">
</picture>

- **Highlight and explain.** Select text in the PDF, pick a color, and write what it means to you. A single English word can bring up its dictionary meaning.
- **Box a diagram.** Draw a box around a figure, or any part of a page, and explain it like a highlight. It works on scanned pages too.
- **Sum up each page.** Write what a page says in your own words, in a field that follows the page you're reading.
- **Mark every page.** Press `G` for "Got it" or `L` for "Look again". The strip above the PDF shows what's left.
- **Type keywords in class.** With no PDF, type a word and press Enter, then explain it later.

### Plan your studying

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/library-dark.png">
  <img src="docs/screenshots/library.png" alt="The library, with the page to go on from, the days until the exam, and subjects as notebooks on a shelf" width="100%">
</picture>

- **Know what to do today.** Set an exam date, and Lockin works out how many pages to read each day. One button takes you back to the page where you stopped.
- **Flick through your subjects.** Each one is a notebook on a shelf, with its own icon and color. Under it, every document shows its page and what's left.
- **Lock in.** Study for 15, 25 or 50 minutes with only your pages and notes on screen, then see what you finished.
- **See your streak.** A small flame lights up for each day you study.

### Review

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/hide-meanings.png" alt="The notes with every meaning hidden behind a Show meaning button"></td>
    <td width="50%"><img src="docs/screenshots/study-sheet.png" alt="A study sheet with page summaries, highlights and a boxed chart, ready to print"></td>
  </tr>
</table>

- **Test yourself.** Hide the meanings you wrote, try to remember each one, then show it.
- **Take it on paper.** A study sheet puts your summaries, highlights and diagrams on one page, ready to print or save as a PDF.
- **Find it again.** Search all your notes and summaries.

### On a phone

<div align="center">
  <img src="docs/screenshots/phone-pdf.png" alt="The PDF on a phone, with Look again and Got it under the page" width="260">
  &nbsp;&nbsp;
  <img src="docs/screenshots/phone-notes.png" alt="The notes for the same PDF on a phone" width="260">
</div>

- **Keep every note.** Changes save as you type. If the connection drops, they wait in the browser and are sent when it's back.
- **Get shown around.** A short tour explains each screen the first time you open it, and plays again from your profile.

**Status:** everything above is built. Review cards and highlighting scanned pages are planned.

## Built with

- [Next.js](https://nextjs.org) 16, React 19, strict TypeScript and Tailwind CSS 4
- [Neon](https://neon.com) for the Postgres database, Google sign-in and private file storage
- [react-pdf](https://github.com/wojtekmaj/react-pdf) to draw PDFs, and zod to check every input on the server
- [Free Dictionary API](https://dictionaryapi.dev) for meanings, from Wiktionary (CC BY-SA)
- Vitest and Playwright for the tests

Each person's rows are kept apart by row-level security in the database, and PDFs open only through short-lived links.

## Run it

You need Node 22.18 or newer and a free Neon project.

1. In Neon, turn on Auth with Google. Turn off sign-up with email.
2. Create a private storage bucket named `pdfs`, and a storage credential that can read and write.
3. Install the packages and make your settings file. `.env.example` says where each value comes from.

   ```sh
   npm ci
   cp .env.example .env.local
   ```

4. Fill in `.env.local`, with your own email address in `ALLOWED_EMAILS`. Leave `DATABASE_URL` for step 6.
5. Create the tables.

   ```sh
   npm run migrate
   ```

6. In Neon's SQL editor, give the app's limited role a password, then put its connection string in `DATABASE_URL`.

   ```sql
   alter role lockin_app with login password 'a-long-random-password';
   ```

7. Start it, then open http://localhost:3000.

   ```sh
   npm run dev
   ```

## Check it

```sh
npm run lint
npm run typecheck
npm test
npm run test:db
npm run test:e2e
```

The last two need a separate Neon branch. Turn on sign-up with email there, put its values in `.env.test.local`, and add `LOCKIN_TEST=yes`. They refuse to run without it, so they don't run against your real notes by mistake. Run `npm run migrate:test` once first.

## Release it

It runs on Vercel, with Neon's main branch for the database, sign-in and files.

1. In Vercel, set every value named in `.env.example` for Production only, before the first build. Leave out `DATABASE_URL_OWNER`, and make `NEXT_PUBLIC_APP_URL` the site's own address.
2. In Neon's Auth settings for the main branch, add that address as a trusted domain, use your own Google client, and keep sign-up with email off.
3. Apply new migrations with `npm run migrate` before the code that needs them.

`NEXT_PUBLIC_APP_URL`, `NEON_AUTH_BASE_URL` and `STORAGE_ENDPOINT` are read while building, so changing one needs a new build.

The design is in `docs/superpowers/specs/`, and `docs/final.html` is the clickable mockup.

## License

Copyright (c) 2027 Kent Jester Gatchalian. All rights reserved. You can read the code here, but please ask before using any of it. See [LICENSE](LICENSE).
