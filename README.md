# Lockin

A private note-taking app for school: import a PDF, highlight it, explain it, review it.

## Run it

Needs Node 22.18 or newer.

```sh
npm ci
cp .env.example .env.local   # then fill it in
npm run dev
```

## Check it

```sh
npm run lint
npm run typecheck
npm test
npm run test:e2e
```

## Release it

It runs on Vercel, with Neon's main branch for the database, sign-in and files.

1. In Vercel, set every value named in `.env.example` for Production only, before the first build. Leave out `DATABASE_URL_OWNER`, and make `NEXT_PUBLIC_APP_URL` the site's own address.
2. In Neon's Auth settings for the main branch, add that address as a trusted domain, use your own Google client, and keep sign-up with email off.
3. Apply new migrations with `npm run migrate` before the code that needs them.

`NEXT_PUBLIC_APP_URL`, `NEON_AUTH_BASE_URL` and `STORAGE_ENDPOINT` are read while building, so changing one needs a new build.

The design is in `docs/superpowers/specs/`, and `docs/final.html` is the clickable mockup.
