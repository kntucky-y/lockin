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

- **Highlight and explain.** Select text in the PDF, pick a color, and write what it means to you. A single English word can bring up its dictionary meaning.
- **Mark every page.** Press `G` for "Got it" or `L` for "Look again". The strip above the PDF shows what's left.
- **Type keywords in class.** With no PDF, type a word and press Enter, then explain it later.
- **Keep every note.** Changes save as you type. If the connection drops, they wait in the browser and are sent when it's back.
- **Find it again.** Search all your notes, and group them by subject in any color.
- **See your streak.** A small flame lights up for each day you study.
- **Get shown around.** A short tour explains each screen the first time you open it, and plays again from your profile.

It works on a laptop or a phone, in light and dark, and by keyboard alone. There is no AI in it, and your files and notes are never sent to an AI service.

<table>
  <tr>
    <td width="56%"><img src="docs/screenshots/library.png" alt="The library, with subjects on the left and a PDF's page progress on the right"></td>
    <td width="22%"><img src="docs/screenshots/phone-pdf.png" alt="The PDF on a phone, with Look again and Got it under the page"></td>
    <td width="22%"><img src="docs/screenshots/phone-notes.png" alt="The notes for the same PDF on a phone"></td>
  </tr>
</table>

The pictures use made-up notes.

**Status:** reading and note-taking work. Review cards and highlighting scanned pages are planned. Only email addresses on the owner's list can sign in, so the live site isn't open to everyone.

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

Lockin is not open source. You may read the code and run an unmodified copy to evaluate it.
Any other use needs written permission from [kntucky-y](https://github.com/kntucky-y). See [LICENSE](LICENSE).
