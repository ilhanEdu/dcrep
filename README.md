<div align="center">

<img src="./brand/dcRep-logo.png" alt="dcRep" width="96" height="96" />

# dcRep

### Reputation that rewards **quality**, not noise.

A reputation layer for Discord communities. A passive bot scores members on the
**substance of what they contribute** - not how much they post - powered by a
transparent scoring engine, an 8-module anti-gaming system, and a polished web
app for profiles, leaderboards, moderation, and billing.

<br/>

[**🌐 Live → dcrep.xyz**](https://dcrep.xyz) &nbsp;·&nbsp;
[Docs](https://dcrep.xyz/docs) &nbsp;·&nbsp;
[Pricing](https://dcrep.xyz/pricing) &nbsp;·&nbsp;
[How scoring works](https://dcrep.xyz/docs/scoring)

<br/>

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js_14-000000?style=flat-square&logo=next.js&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js_v14-5865F2?style=flat-square&logo=discord&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Drizzle](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=flat-square&logo=drizzle&logoColor=black)
![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?style=flat-square&logo=turborepo&logoColor=white)
![Tests](https://img.shields.io/badge/tests-65_passing-3aa675?style=flat-square)
![Status](https://img.shields.io/badge/status-live-2bb3c0?style=flat-square)

</div>

---

## ✨ Why dcRep

Most "level" bots reward spam - more messages, more XP. dcRep flips that: it
measures **helpfulness, depth, and trust** so the people who actually carry a
community rise to the top, and gaming the system doesn't work.

|  | |
|---|---|
| 🧠 **Quality-first scoring** | A transparent `Q·V·I·C` model (0–1000) - the same math runs in the bot *and* the web app, so scores can never drift. |
| 🛡️ **Anti-gaming built in** | 8 detection modules catch reaction-trading, endorsement rings, sybils, spam bursts, duplication, flooding, mod abuse, and fake-helpful patterns. |
| 🏆 **Tiers, archetypes & badges** | 7 configurable tiers (Observer → Legend), playstyle archetypes, and earned badges. |
| 📊 **Web dashboard** | Public profiles & leaderboards, member dashboards, moderator tools, and an admin panel with a setup wizard. |
| 🪙 **Crypto-native billing** | Non-custodial USDC/USDT checkout, paid **directly to your wallet**, verified on-chain. |
| ⚙️ **Zero-babysit ops** | Passive bot, durable recompute queue, scheduled workers, and graceful degradation. |

---

## 🧮 How scoring works

```text
Base  (0–100)   =  Q · 0.35  +  V · 0.30  +  I · 0.20  +  C · 0.15
Final (0–1000)  =  clamp( Base · 10 − penalties , 0 , 1000 )
```

| Component | Measures |
|:--:|---|
| **Q** - Quality | Substance of contributions (depth, code, links, structure) |
| **V** - Value | Peer & moderator endorsements of genuinely helpful work |
| **I** - Impact | How much a member moves conversations and unblocks others |
| **C** - Consistency | Sustained, reliable participation over time |

Scores **decay** gently over time so reputation reflects *current* standing, and
anti-gaming **penalties** subtract from the final score. Seven tiers map onto the
0–1000 range with fully configurable thresholds.

> Full breakdown: **[dcrep.xyz/docs/scoring](https://dcrep.xyz/docs/scoring)** ·
> [fairness model](https://dcrep.xyz/docs/fairness)

---

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Discord
    GW([Gateway events])
  end
  subgraph "Fly.io · 24/7"
    BOT["🤖 Bot - discord.js v14<br/>events · commands · workers"]
  end
  subgraph "AWS · CloudFront + Lambda"
    WEB["🌐 Web - Next.js 14<br/>profiles · dashboards · admin"]
  end
  CORE["📦 @dcrep/scoring + anti-gaming<br/>(pure, shared, unit-tested)"]
  DB[("🗄️ PostgreSQL · Supabase")]
  CHAIN[("🪙 On-chain<br/>USDC / USDT")]

  GW --> BOT
  BOT --> CORE
  WEB --> CORE
  BOT --> DB
  WEB --> DB
  WEB -->|verify payment| CHAIN
```

The scoring & anti-gaming logic lives in **pure, I/O-free packages** imported by
both the bot and the web app - a single source of truth, fully unit-tested.

---

## 📂 Monorepo layout

```text
packages/
  shared/        Types, constants (tiers, plans), pure utils, env validation
  scoring/       Q/V/I/C components, composite, tiers, penalties, decay,
                 archetypes, badges - fully unit-tested, no I/O
  anti-gaming/   8 detection modules - fully unit-tested
  db/            Drizzle schema, lazy client, queries, migrations
apps/
  bot/           discord.js v14 Gateway bot - events, slash commands,
                 anti-gaming wiring, workers, durable recompute queue
  web/           Next.js 14 - public profiles & leaderboards, member
                 dashboard, mod + admin panels, setup wizard, crypto billing
```

---

## 🧰 Tech stack

| Layer | Tools |
|---|---|
| **Language** | TypeScript (strict) |
| **Bot** | discord.js v14 · tsx |
| **Web** | Next.js 14 (App Router) · React 18 · NextAuth (Discord OAuth) |
| **Data** | PostgreSQL · Drizzle ORM |
| **Monorepo** | Turborepo · npm workspaces |
| **Testing** | Vitest (65 unit tests) |
| **Hosting** | Web → AWS (SST) · Bot → Fly.io · DB → Supabase |
| **Payments** | Non-custodial on-chain (USDC · Ethereum / USDT · BSC) |

---

## 🚀 Quickstart

```bash
# 1. Install
npm install

# 2. Verify everything
npm test          # scoring + anti-gaming + bot suites
npm run typecheck # every package + app

# 3. Configure - copy and fill in credentials
cp .env.example .env
```

| Need | Where |
|---|---|
| Discord app (bot token, client id/secret) | <https://discord.com/developers> |
| PostgreSQL URL | Supabase / Neon / local |
| NextAuth secret (`openssl rand -base64 32`) | - |
| `PLATFORM_ADMIN_DISCORD_IDS` | your Discord user id(s) for the `/admin` panel |

```bash
# 4. Database + commands + run
npm run db:migrate                 # apply migrations
npm -w @dcrep/bot run register     # register slash commands (global)
npm -w @dcrep/bot run dev          # start the bot
npm -w @dcrep/web run dev          # web app on http://localhost:3000
```

> `.env` ships with `NODE_ENV=development` - don't `source` it into a
> `next build` shell. `next build` sets production itself.

---

## ☁️ Deployment

| Component | Platform | Notes |
|---|---|---|
| **Web** | AWS (SST) | Auto-deploys on push to `main` via `deploy.yml` |
| **Bot** | Fly.io | Always-on worker (`fly deploy`), ~$2–3/mo |
| **Database** | Supabase | Managed Postgres |

Full guide: **[docs/deployment/DEPLOYMENT.md](docs/deployment/DEPLOYMENT.md)**.

---

## 💳 Billing & plans

`BILLING_ENABLED=false` (default) → everything unlocked, free for everyone.
Set it to `true` to gate premium features (custom scoring weights, anti-gaming
dashboard) per plan.

Upgrades are paid in **stablecoins straight to the project wallet** and verified
on-chain - non-custodial, no processor, no middleman. Each invoice uses a unique
exact amount with one-time tx-hash verification, so payments can't be replayed or
spoofed. Free comps, blocklists, and promo codes are managed from the in-app
**platform admin** panel (`/admin`).

---

## ✅ Status

- ✅ Foundation, scoring engine, anti-gaming engine (65 unit tests)
- ✅ Live bot - events, commands, workers, durable queue, onboarding, backfill
- ✅ Web app - public + member + mod + admin + setup + billing
- ✅ Crypto billing, platform admin, promo codes, server blocklist
- ✅ Security - same-origin + rate limiting, audit immutability, CSP/headers
- ✅ **Deployed & live at [dcrep.xyz](https://dcrep.xyz)**

---

## 📜 License

© 2026 dcRep. All rights reserved. This is a commercial project and is **not**
open source. You may not copy, redistribute, or deploy it without permission.

<div align="center">
<br/>
Built with care by <a href="https://x.com/ilhanEdu">@ilhanEdu</a> · <a href="https://dcrep.xyz">dcrep.xyz</a>
</div>
