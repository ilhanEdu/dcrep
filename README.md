# dcRep

A reputation layer for Discord. Scores members on **contribution quality** —
not message volume — via a passive bot, a scoring engine, an anti-gaming engine,
and a web app for profiles, leaderboards, moderation, and admin.

Built from [implementation_plan.md](implementation_plan.md), which was derived
from `dcRep_source_of_truth.pdf` (the 24-page product spec).

## Monorepo layout

```
packages/
  shared/        Types, constants (tiers, plans), pure utils, env validation
  scoring/       Q/V/I/C components, composite, tiers, penalties, decay,
                 archetypes, badges  — fully unit-tested, no I/O
  anti-gaming/   8 detection modules (reaction-trading, endorsement-rings,
                 sybil, spam-burst, content-duplication, channel-flooding,
                 mod-abuse, fake-helpful) — fully unit-tested
  db/            Drizzle schema (15 tables), client, drizzle-kit config
apps/
  bot/           discord.js v14 Gateway bot (event handlers, feature extraction
                 wired to the scoring engine)
  web/           Next.js 14 app — the rebuild target for the standalone prototype
```

The scoring math is a **single source of truth in code**: the bot and web app
both import `@dcrep/scoring`, so they can never drift.

### Other files

- `dcRep (standalone).html` — a bundled **static prototype** of the web app
  (mock data). It is the visual/UX reference for the Phase 5 Next.js rebuild.
- `index.html` / `script.js` / `styles.css` — the standalone **waitlist /
  manifesto landing page** (localStorage only).

## Scoring model (as implemented)

```
Base (0–100)  = Q·0.35 + V·0.30 + I·0.20 + C·0.15
Final (0–1000)= clamp( Base·10 − penalties , 0, 1000 )
```

7 tiers: **Observer → Contributor → Regular → Trusted → Veteran → Expert →
Legend** (configurable thresholds). Defaults live in
[packages/scoring/src/constants.ts](packages/scoring/src/constants.ts) and
[packages/shared/src/constants.ts](packages/shared/src/constants.ts).

## Develop

```bash
npm install
npm test          # runs scoring + anti-gaming + bot test suites
npm run typecheck # typechecks every package and app
```

Current status: **60 unit tests passing**, all packages typecheck clean.

## What you need to provide before the bot/web run live

These are external credentials the code cannot generate. Copy `.env.example`
to `.env` and fill in:

| Need | Where | Used by |
|---|---|---|
| Discord application (Bot Token, Client ID/Secret, Public Key) | https://discord.com/developers/applications | bot + web auth |
| PostgreSQL database URL | Supabase (or Neon / local Docker) | db, bot, web |
| Redis URL | Upstash (or local) | bot queue/cache |
| NextAuth secret | `openssl rand -base64 32` | web sessions |
| Stripe keys (optional until billing) | https://dashboard.stripe.com | web billing |

Then:

```bash
npm run db:push                 # create tables in your database
npm -w @dcrep/bot run register  # register slash commands
npm -w @dcrep/bot run dev       # start the bot
npm -w @dcrep/web run dev       # start the web app on :3000
```

## Build order (per the plan)

- ✅ **Phase 1 (foundation)** — monorepo, shared types, db schema, app scaffolds
- ✅ **Phase 2 (scoring engine)** — complete + tested
- ✅ **Phase 3 (anti-gaming engine)** — complete + tested
- ⏳ **Phase 4 (bot)** — Gateway connect + messageCreate pipeline scaffolded;
  remaining events, slash commands, workers, role sync, DM notifier, queue
- ⏳ **Phase 5 (web app)** — port the prototype views to Next.js, wired to the DB
- ⏳ **Phase 6** — onboarding, Stripe billing, notifications
- ⏳ **Phase 7** — edge cases, retention, performance, security, deploy
