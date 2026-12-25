# Questify

Turns an event into quests, points, a live ranking and real prizes. Arabic and English, phone and web.

| Folder            | What it is                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `apps/app`        | The app for players and event staff (Expo). Its web version is served under `/play`           |
| `apps/web`        | The organizer dashboard, the Questify console, public, station and big-screen pages (Next.js) |
| `apps/api`        | The API and its database migrations (Fastify, PostgreSQL, Redis)                              |
| `packages/shared` | Words in both languages, design tokens, and the rules both sides follow                       |
| `ops`             | Hosting files, alerts, monitoring, load tests                                                 |
| `scripts`         | Checks, private preview, deploy steps                                                         |
| `docs`            | Start at [`docs/README.md`](docs/README.md)                                                   |

## Run it

Node 22, pnpm and Docker.

```sh
pnpm install
node scripts/preview-expedition.mjs --build --journal
```

The player is at `http://localhost:3298/play`, the dashboard at `http://localhost:3298`, the sign-in codes at
`http://127.0.0.1:4211`. Everything is synthetic and disappears when it stops.

## Check it

| Command                                   | Checks                                                                                             |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm ci:changed`                         | Lint, limits, format, types, all tests (needs the test database, `docs/RUNBOOK.md` "Local checks") |
| `pnpm --filter @questify/web e2e`         | The browser tests                                                                                  |
| `pnpm --filter @questify/web e2e:preview` | A player's whole evening, against the running preview                                              |
| `pnpm audit`                              | Known holes in packages                                                                            |

## Ship it

[`docs/RELEASE.md`](docs/RELEASE.md): what must be true, the order, and how to go back.
