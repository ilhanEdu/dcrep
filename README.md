# dcRep

A reputation layer for Discord. Scores members on **contribution quality** —
not message volume — via a passive bot, a scoring engine, an anti-gaming engine,
and a web app for profiles, leaderboards, moderation, and admin.

Built from [implementation_plan.md](implementation_plan.md), derived from
`dcRep_source_of_truth.pdf` (the product spec).

## Monorepo layout

```
packages/
  shared/        Types, constants (tiers, plans), pure utils, env validation
  scoring/       Q/V/I/C components, composite, tiers, penalties, decay,
                 archetypes, badges  — fully unit-tested, no I/O
  anti-gaming/   8 detection modules (reaction-trading, endorsement-rings,
                 sybil, spam-burst, content-duplication, channel-flooding,
                 mod-abuse, fake-helpful) — fully unit-tested
  db/            Drizzle schema (20 tables), lazy client, queries, migrations
apps/
  bot/           discord.js v14 Gateway bot — events, 15 slash commands,
                 anti-gaming wiring, workers (decay/cleanup/digest/archetype),
                 durable recompute queue
  web/           Next.js 14 app — public profiles & leaderboards, member
                 dashboard, mod + admin panels, setup wizard, Stripe billing
```

The scoring math is a **single source of truth in code**: the bot and web app
both import `@dcrep/scoring`, so they can never drift.

## Scoring model

```
Base (0–100)  = Q·0.35 + V·0.30 + I·0.20 + C·0.15
Final (0–1000)= clamp( Base·10 − penalties , 0, 1000 )
```

7 tiers: **Observer → Contributor → Regular → Trusted → Veteran → Expert →
Legend** (configurable thresholds). Defaults in
[packages/scoring/src/constants.ts](packages/scoring/src/constants.ts) and
[packages/shared/src/constants.ts](packages/shared/src/constants.ts).

## Develop

```bash
npm install
npm test          # scoring + anti-gaming + bot suites (63 tests)
npm run typecheck # every package + app
```

Copy `.env.example` → `.env` and fill in credentials:

| Need | Where | Used by |
|---|---|---|
| Discord app (bot token, client id/secret) | https://discord.com/developers | bot + web auth |
| PostgreSQL URL | Supabase / Neon / local | db, bot, web |
| NextAuth secret (`openssl rand -base64 32`) | — | web sessions |
| Stripe keys (only if `BILLING_ENABLED=true`) | https://dashboard.stripe.com | web billing |
| Redis URL | optional | not required — the recompute queue is durable in Postgres |

Then:

```bash
npm run db:migrate              # apply migrations
npm -w @dcrep/bot run register  # register slash commands
npm -w @dcrep/bot run dev       # start the bot
npm -w @dcrep/web run dev       # web app on :3000
```

> **Note:** `.env` ships with `NODE_ENV=development`; don't `source` it into a
> `next build` shell (it pulls in dev React). `next build` sets production itself.

## Free vs. paid

`BILLING_ENABLED` defaults to `false` → every feature is unlocked with no member
caps (free for everyone). Set it to `true` to enforce `PLAN_LIMITS` per Stripe
subscription. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Status

Phases 1–5 complete; launch-readiness items A1–A6, B7–B13, C14–C16, D17–D23
done. See [implementation_plan.md](implementation_plan.md) for the full roadmap
and [EDGE_CASES.md](EDGE_CASES.md) for spec §16 coverage.

- ✅ Foundation, scoring engine, anti-gaming engine (63 unit tests)
- ✅ Live bot: events, commands, workers, durable queue, onboarding, backfill
- ✅ Web app: public + member + mod + admin + setup + billing
- ✅ Billing (Stripe webhook), notifications, security (RLS, audit immutability,
  CSP/headers, rate limiting), caching, SEO/OG, health checks, retention
- ▫️ Remaining: deploy to hosting, optional Sentry SDK, load testing

## Other files

- [DEPLOYMENT.md](DEPLOYMENT.md) — Vercel (web) + Fly/Railway (bot) guide
- [EDGE_CASES.md](EDGE_CASES.md) — spec §16 coverage matrix
- `dcRep_source_of_truth.pdf` — the product spec
