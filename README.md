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

The design is in `docs/superpowers/specs/`, and `docs/final.html` is the clickable mockup.
