# dcRep — Full Implementation Plan

> Building a Discord reputation scoring system from the [dcRep_source_of_truth.pdf](file:///Users/amanali/Downloads/dcRep/dcRep_source_of_truth.pdf) specification (24 pages, 18 sections).

## Tech Stack Decision

| Layer | Technology | Rationale |
|---|---|---|
| **Runtime** | Node.js 20+ (LTS) | Discord.js native, shared JS with frontend |
| **Discord Bot** | discord.js v14 | Industry standard, full Gateway + REST support |
| **Web Framework** | Next.js 14 (App Router) | SSR for profiles, API routes, Discord OAuth2 |
| **Database** | PostgreSQL 16 (via Supabase) | Relational data, JSON columns, full-text, row-level security |
| **ORM** | Drizzle ORM | Type-safe, lightweight, great Postgres support |
| **Cache / Queue** | Redis (Upstash) | Score caching, event queue, rate limiting |
| **Auth** | NextAuth.js + Discord OAuth2 | `identify` + `guilds` scopes, server-side sessions |
| **Payments** | Stripe | Per-server monthly billing (Free/Community/Pro/Enterprise) |
| **Hosting** | Vercel (web) + Railway/Fly.io (bot) | Separate deployments for web app and persistent bot process |
| **Monorepo** | Turborepo | Shared types/utils between bot and web app |

> [!IMPORTANT]
> **Why Monorepo?** The bot and web app share: database schema, scoring logic, type definitions, and utility functions. A monorepo prevents drift between the two and ensures the scoring engine is a single source of truth in code.

---

## Project Structure

```
dcRep/
├── turbo.json
├── package.json
├── packages/
│   ├── db/                          # Drizzle schema + migrations + queries
│   │   ├── schema/
│   │   │   ├── servers.ts
│   │   │   ├── members.ts
│   │   │   ├── contributions.ts
│   │   │   ├── endorsements.ts
│   │   │   ├── penalties.ts
│   │   │   ├── reactions.ts
│   │   │   ├── scores.ts
│   │   │   ├── audit-logs.ts
│   │   │   ├── anti-gaming-flags.ts
│   │   │   ├── badges.ts
│   │   │   ├── subscriptions.ts
│   │   │   └── index.ts
│   │   ├── migrations/
│   │   ├── queries/                  # Reusable query functions
│   │   └── drizzle.config.ts
│   ├── scoring/                     # Core scoring engine (shared)
│   │   ├── quality.ts               # Quality component (Q)
│   │   ├── validation.ts            # Validation component (V)
│   │   ├── impact.ts                # Impact component (I)
│   │   ├── consistency.ts           # Consistency component (C)
│   │   ├── composite.ts             # Base Score = Q*0.35 + V*0.30 + I*0.20 + C*0.15
│   │   ├── penalties.ts             # Penalty application
│   │   ├── decay.ts                 # Score decay logic
│   │   ├── tiers.ts                 # Tier thresholds + role mappings
│   │   ├── archetypes.ts            # Contribution archetype assignment
│   │   ├── badges.ts                # Badge trigger evaluation
│   │   └── constants.ts             # Default weights, thresholds, caps
│   ├── anti-gaming/                 # Anti-gaming detection engine (shared)
│   │   ├── reaction-trading.ts
│   │   ├── endorsement-rings.ts
│   │   ├── sybil-detection.ts
│   │   ├── spam-burst.ts
│   │   ├── content-duplication.ts
│   │   ├── channel-flooding.ts
│   │   ├── mod-abuse.ts
│   │   └── index.ts
│   └── shared/                      # Shared types and utilities
│       ├── types.ts
│       ├── constants.ts
│       └── utils.ts
├── apps/
│   ├── bot/                         # Discord bot (persistent process)
│   │   ├── src/
│   │   │   ├── index.ts             # Bot entry point
│   │   │   ├── events/              # Discord Gateway event handlers
│   │   │   │   ├── messageCreate.ts
│   │   │   │   ├── messageDelete.ts
│   │   │   │   ├── messageUpdate.ts
│   │   │   │   ├── messageReactionAdd.ts
│   │   │   │   ├── messageReactionRemove.ts
│   │   │   │   ├── threadCreate.ts
│   │   │   │   ├── threadMembersUpdate.ts
│   │   │   │   ├── guildMemberAdd.ts
│   │   │   │   ├── guildMemberRemove.ts
│   │   │   │   └── guildMemberUpdate.ts
│   │   │   ├── commands/            # Slash commands
│   │   │   │   ├── profile.ts
│   │   │   │   ├── leaderboard.ts
│   │   │   │   ├── endorse.ts
│   │   │   │   ├── myrep.ts
│   │   │   │   ├── rep.ts
│   │   │   │   ├── appeal.ts
│   │   │   │   ├── vacation.ts
│   │   │   │   ├── opt-out.ts
│   │   │   │   ├── modflag.ts
│   │   │   │   ├── mod/
│   │   │   │   │   ├── endorse.ts
│   │   │   │   │   ├── penalty.ts
│   │   │   │   │   └── review.ts
│   │   │   │   └── admin/
│   │   │   │       ├── config.ts
│   │   │   │       └── status.ts
│   │   │   ├── workers/             # Background job processors
│   │   │   │   ├── score-compute.ts # Periodic score recomputation
│   │   │   │   ├── decay-worker.ts  # Daily decay processor
│   │   │   │   ├── leaderboard-worker.ts  # 24h leaderboard refresh
│   │   │   │   ├── archetype-worker.ts    # Monthly archetype update
│   │   │   │   └── cleanup-worker.ts      # Data retention enforcement
│   │   │   ├── queue/               # Event queue (Redis-backed)
│   │   │   │   ├── producer.ts
│   │   │   │   └── consumer.ts
│   │   │   └── utils/
│   │   │       ├── role-sync.ts     # Discord role management
│   │   │       ├── dm-notifier.ts   # DM notification batching
│   │   │       └── embeds.ts        # Discord embed builders
│   │   └── package.json
│   └── web/                         # Next.js web app
│       ├── src/
│       │   ├── app/
│       │   │   ├── layout.tsx
│       │   │   ├── page.tsx                     # Landing page
│       │   │   ├── pricing/page.tsx
│       │   │   ├── api/
│       │   │   │   ├── auth/[...nextauth]/route.ts  # Discord OAuth2
│       │   │   │   ├── webhooks/stripe/route.ts
│       │   │   │   ├── members/[id]/route.ts
│       │   │   │   ├── servers/[id]/route.ts
│       │   │   │   ├── leaderboard/[serverId]/route.ts
│       │   │   │   ├── export/route.ts
│       │   │   │   └── admin/...
│       │   │   ├── u/[userId]/page.tsx           # Public member profile
│       │   │   ├── s/[serverId]/
│       │   │   │   └── leaderboard/page.tsx      # Public server leaderboard
│       │   │   ├── dashboard/
│       │   │   │   ├── page.tsx                   # Member dashboard
│       │   │   │   ├── settings/page.tsx
│       │   │   │   └── [serverId]/
│       │   │   │       ├── page.tsx               # Server dashboard
│       │   │   │       ├── mod/                   # Mod panel
│       │   │   │       │   ├── page.tsx
│       │   │   │       │   ├── flags/page.tsx
│       │   │   │       │   ├── members/page.tsx
│       │   │   │       │   └── reports/page.tsx
│       │   │   │       └── admin/                 # Admin panel
│       │   │   │           ├── page.tsx
│       │   │   │           ├── config/page.tsx
│       │   │   │           ├── billing/page.tsx
│       │   │   │           ├── audit/page.tsx
│       │   │   │           └── danger/page.tsx
│       │   │   └── setup/[serverId]/page.tsx      # Setup wizard
│       │   ├── components/
│       │   │   ├── ui/                # Design system components
│       │   │   ├── profile/           # Profile page components
│       │   │   ├── leaderboard/       # Leaderboard components
│       │   │   ├── dashboard/         # Dashboard components
│       │   │   ├── mod/               # Mod panel components
│       │   │   ├── admin/             # Admin panel components
│       │   │   └── setup/             # Setup wizard components
│       │   ├── lib/
│       │   │   ├── auth.ts
│       │   │   ├── stripe.ts
│       │   │   └── utils.ts
│       │   └── styles/
│       │       └── globals.css
│       └── package.json
```

---

## Database Schema (Core Tables)

> [!NOTE]
> All tables include `created_at` and `updated_at` timestamps. Discord IDs are stored as `varchar(20)` (snowflake IDs).

```sql
-- Core entities
servers (id, discord_guild_id, name, icon, owner_discord_id, plan, config JSONB, setup_complete, installed_at)
members (id, discord_user_id, username, avatar, global_data JSONB)
server_members (id, server_id FK, member_id FK, tier, score, vacation_mode, opted_out, is_mod, is_admin, tracking_start, last_active)

-- Scoring data
contributions (id, server_member_id FK, channel_discord_id, channel_type, message_discord_id, content_hash, features JSONB, quality_score, type ENUM, scored_at, voided)
reactions (id, contribution_id FK, reactor_server_member_id FK, emoji, reactor_tier, weight, is_trading_flagged, created_at)
endorsements (id, endorser_server_member_id FK, target_server_member_id FK, contribution_id FK nullable, reason, weight, type ENUM[peer|mod_high_value], voided, created_at)
score_events (id, server_member_id FK, component ENUM[Q|V|I|C|penalty|decay], delta, reason, source_id, created_at)
score_history (id, server_member_id FK, date, q_score, v_score, i_score, c_score, penalties, total_score, tier)

-- Anti-gaming
anti_gaming_flags (id, server_id FK, flag_type ENUM, involved_member_ids JSONB, evidence JSONB, status ENUM[pending|confirmed|dismissed], reviewed_by FK nullable, reviewed_at, created_at)
penalties (id, server_member_id FK, amount, reason, applied_by FK nullable, is_automatic, is_reversible, reversed, appeal_id FK nullable, created_at)
appeals (id, penalty_id FK, server_member_id FK, reason, status ENUM[open|resolved_upheld|resolved_reversed], resolved_by FK nullable, resolved_at, created_at)

-- Recognition
badges (id, server_member_id FK, badge_type ENUM, earned_at)
archetypes (id, server_member_id FK, primary_archetype ENUM, secondary_archetypes JSONB, computed_at)

-- Admin/config
channel_configs (id, server_id FK, channel_discord_id, channel_type ENUM, custom_weight nullable)
tier_configs (id, server_id FK, tier_number, min_score, discord_role_id)
audit_logs (id, server_id FK, actor_server_member_id FK, action ENUM, target_id, details JSONB, created_at)

-- Billing
subscriptions (id, server_id FK, stripe_customer_id, stripe_subscription_id, plan ENUM, status, current_period_end, created_at)

-- Notifications
notifications (id, server_member_id FK, type ENUM, title, body, read, data JSONB, created_at)
```

---

## Phased Build Order

### Phase 1: Foundation (Infrastructure + Database + Auth)

> **Goal**: Monorepo scaffolded, database schema deployed, Discord OAuth2 working, bot connects to Discord Gateway.

| # | Task | Files |
|---|---|---|
| 1.1 | Initialize Turborepo monorepo with `apps/bot`, `apps/web`, `packages/db`, `packages/scoring`, `packages/anti-gaming`, `packages/shared` | `turbo.json`, root `package.json`, workspace configs |
| 1.2 | Set up Drizzle ORM + PostgreSQL (Supabase) connection | `packages/db/drizzle.config.ts`, `packages/db/client.ts` |
| 1.3 | Create full database schema (all tables above) + initial migration | `packages/db/schema/*.ts`, `packages/db/migrations/` |
| 1.4 | Set up Next.js 14 app with App Router | `apps/web/` |
| 1.5 | Implement Discord OAuth2 via NextAuth.js (`identify` + `guilds` scopes, server-side sessions) | `apps/web/src/app/api/auth/[...nextauth]/route.ts`, `apps/web/src/lib/auth.ts` |
| 1.6 | Set up Discord bot with discord.js v14 (Gateway connection, intent registration) | `apps/bot/src/index.ts` |
| 1.7 | Set up Redis connection (Upstash) for event queue | `apps/bot/src/queue/` |
| 1.8 | Define shared types (Tier enum, ScoreComponent, ContributionType, ChannelType, etc.) | `packages/shared/types.ts`, `packages/shared/constants.ts` |
| 1.9 | Environment variable configuration + validation | `.env.example`, `packages/shared/env.ts` |

**Verification**: Bot connects to Discord, web app starts, OAuth2 login works, database tables exist.

---

### Phase 2: Scoring Engine (Core Logic)

> **Goal**: The complete scoring engine exists as a testable package, independent of Discord or the web app.

| # | Task | Files |
|---|---|---|
| 2.1 | **Quality Component (Q)**: Substance threshold (80 chars default), code block/link/list detection, high-value channel multiplier, thread reply analysis, originality check (24h dedup), low-effort pattern matching (configurable list), channel-type scoring profiles | `packages/scoring/quality.ts` |
| 2.2 | **Validation Component (V)**: Tier-weighted reactions (0.2→2.0), tier-weighted endorsements (0→2.5), mod "High Value" endorsement (+50), "sparked discussion" bonus (3+ distinct repliers), thread reach bonus (10+ replies), endorsement cap (5/member/24h) | `packages/scoring/validation.ts` |
| 2.3 | **Impact Component (I)**: Bookmark signals (2+ members), reply-chain references, solved/answered thread credit, cross-reference tracking, content longevity weighting | `packages/scoring/impact.ts` |
| 2.4 | **Consistency Component (C)**: Rolling 30-day window, binary daily quality flag, streak bonuses, recovery logic, vacation awareness | `packages/scoring/consistency.ts` |
| 2.5 | **Composite Score**: `Base = Q*0.35 + V*0.30 + I*0.20 + C*0.15`, Final = Base − Penalties, clamped 0–1000 | `packages/scoring/composite.ts` |
| 2.6 | **Tier System**: 7 tiers (Observer→Legend), configurable thresholds (±server), auto-assignment | `packages/scoring/tiers.ts` |
| 2.7 | **Penalty System**: All penalty types (spam burst −15, duplicate −5, reaction trading −20, endorsement ring −30, sybil −50, manual mod penalty), reversibility rules | `packages/scoring/penalties.ts` |
| 2.8 | **Decay System**: 14-day grace period, −2/day (configurable −1 to −5), tier floor protection, vacation mode pause, server-wide pause | `packages/scoring/decay.ts` |
| 2.9 | **Archetype Engine**: 7 archetypes (Helper, Researcher, Builder, Curator, Mentor, Connector, Anchor), 1 primary + 2 secondary, monthly update | `packages/scoring/archetypes.ts` |
| 2.10 | **Badge Engine**: 8 achievement badges, trigger conditions, one-time award | `packages/scoring/badges.ts` |
| 2.11 | **Constants**: All default weights, thresholds, caps, pattern lists | `packages/scoring/constants.ts` |
| 2.12 | **Unit Tests**: Full test coverage for each scoring component + composite + edge cases | `packages/scoring/__tests__/` |

**Verification**: All unit tests pass. Score computation is deterministic and matches spec formulas.

---

### Phase 3: Anti-Gaming Engine

> **Goal**: All 8 anti-gaming detection modules implemented and tested.

| # | Task | Files |
|---|---|---|
| 3.1 | **Reaction Trading Detection**: ≥5 mutual reactions in 72h, asymmetric timing patterns, weight reduction to 0.1 | `packages/anti-gaming/reaction-trading.ts` |
| 3.2 | **Endorsement Ring Detection**: Graph analysis for ≥3-node cycles, immediate reciprocal endorsements, weight zeroing + 30-day cooldown | `packages/anti-gaming/endorsement-rings.ts` |
| 3.3 | **Sybil Detection**: <14-day accounts endorsing same target, zero-contribution endorsers, 0.2 weight for new accounts | `packages/anti-gaming/sybil-detection.ts` |
| 3.4 | **Spam Burst Detection**: 10+ messages <60 chars in 5min, non-social channels, 3x repeat = −15 + 2h cooldown, "burst-allowed" channel override | `packages/anti-gaming/spam-burst.ts` |
| 3.5 | **Content Duplication Detection**: Cosine similarity (≥80%) per author, 7-day window, −5 per instance | `packages/anti-gaming/content-duplication.ts` |
| 3.6 | **Channel Flooding Prevention**: Diminishing returns (60% per additional message/channel/24h), daily caps | `packages/anti-gaming/channel-flooding.ts` |
| 3.7 | **Mod/Admin Abuse Detection**: Self-endorsement block, 3x same-target/7d flag, admin self-score flag, immutable audit logging | `packages/anti-gaming/mod-abuse.ts` |
| 3.8 | **Fake Helpful Reply Detection**: Help channel reply thresholds (150 chars OR code/link/steps), 48h no-reaction halving | `packages/anti-gaming/fake-helpful.ts` |
| 3.9 | **Unit Tests**: Full test coverage for all detection modules | `packages/anti-gaming/__tests__/` |

**Verification**: All unit tests pass. Detection correctly flags known gaming patterns without false positives on legitimate behavior.

---

### Phase 4: Discord Bot (Event Processing + Commands)

> **Goal**: Bot is live, passively processes all Discord events, serves all slash commands, manages roles.

| # | Task | Files |
|---|---|---|
| 4.1 | **Event: messageCreate** — Process new messages: feature extraction (length, structure, code blocks, links, channel), content hash, quality scoring, spam burst check, duplicate check, channel flooding check. Store as Contribution Object. | `apps/bot/src/events/messageCreate.ts` |
| 4.2 | **Event: messageDelete** — Void all contribution objects for that message, retroactively adjust score | `apps/bot/src/events/messageDelete.ts` |
| 4.3 | **Event: messageUpdate** — Re-score within 5-min window only, update stored text beyond 5-min, no quality re-score | `apps/bot/src/events/messageUpdate.ts` |
| 4.4 | **Event: messageReactionAdd** — Record reaction with reactor's tier weight, trigger reaction-trading detection | `apps/bot/src/events/messageReactionAdd.ts` |
| 4.5 | **Event: messageReactionRemove** — Remove validation weight retroactively | `apps/bot/src/events/messageReactionRemove.ts` |
| 4.6 | **Events: threadCreate, threadMembersUpdate** — Track thread engagement, "sparked discussion" bonus, solved markers | `apps/bot/src/events/thread*.ts` |
| 4.7 | **Events: guildMemberAdd/Remove/Update** — Member tracking, role sync, inactive marking | `apps/bot/src/events/guildMember*.ts` |
| 4.8 | **Slash Commands**: All 15 commands per spec (/profile, /leaderboard, /endorse, /myrep, /rep, /appeal, /vacation, /opt-out, /modflag, /mod endorse, /mod penalty, /mod review, /admin config, /admin status) with proper permission guards | `apps/bot/src/commands/` |
| 4.9 | **Role Sync Worker**: When tier changes, update Discord roles; handle permission errors gracefully | `apps/bot/src/utils/role-sync.ts` |
| 4.10 | **DM Notification System**: Tier change DMs, penalty DMs, endorsement DMs. Batch if 5+ DMs/day into single daily summary | `apps/bot/src/utils/dm-notifier.ts` |
| 4.11 | **Embed Builders**: Profile embed, leaderboard embed, score summary embed, all styled consistently | `apps/bot/src/utils/embeds.ts` |
| 4.12 | **Event Queue**: Redis-backed queue for async score computation. Events are queued immediately, processed by workers | `apps/bot/src/queue/` |
| 4.13 | **Workers**: Score compute (real-time), decay (daily cron), leaderboard refresh (24h), archetype update (monthly), data cleanup (retention policy) | `apps/bot/src/workers/` |
| 4.14 | **Bot message/webhook filtering**: Ignore all bot messages and webhook messages | All event handlers |
| 4.15 | **Discord API outage resilience**: Local event queue, 24h max backlog, process on reconnect | `apps/bot/src/queue/` |

**Verification**: Bot joins a test server, processes messages/reactions/endorsements, computes scores correctly, assigns roles, sends DMs. All commands respond properly.

---

### Phase 5: Web App (All Views)

> **Goal**: Full web application with all public, member, mod, and admin views.

| # | Task | Files |
|---|---|---|
| **Public Pages** |||
| 5.1 | **Landing Page**: Explain dcRep, how it works, feature showcase, CTA to add to server | `apps/web/src/app/page.tsx` |
| 5.2 | **Pricing Page**: 4 plans (Free/Community/Pro/Enterprise) with feature comparison table | `apps/web/src/app/pricing/page.tsx` |
| 5.3 | **Public Profile** (`/u/{userId}`): Avatar, username, tier (name + color), score (large), score breakdown bar (Q/V/I/C), archetype, badges, best contributions (top 5), endorsements (last 5), 30-day score chart, server list. Respect opt-out. | `apps/web/src/app/u/[userId]/page.tsx` |
| 5.4 | **Public Leaderboard** (`/s/{serverId}/leaderboard`): All 7 leaderboard types (Top Reputation, Helpers, Researchers, Most Endorsed, Rising Stars, All-Time Legends, Past Pillars). Respect opt-out exclusion and admin public/private setting. | `apps/web/src/app/s/[serverId]/leaderboard/page.tsx` |
| **Logged-in Member Views** |||
| 5.5 | **Member Dashboard**: Server selector (tabs for each dcRep server), overview of standing per server | `apps/web/src/app/dashboard/page.tsx` |
| 5.6 | **Server Dashboard**: Score breakdown, contribution feed (30 days), endorsements given/received, standing in leaderboard | `apps/web/src/app/dashboard/[serverId]/page.tsx` |
| 5.7 | **Settings Page**: Privacy toggle (opt-out), notification preferences, vacation mode toggle, data export, delete request | `apps/web/src/app/dashboard/settings/page.tsx` |
| **Mod Panel** |||
| 5.8 | **Mod Home**: Anti-gaming flags review queue (pending flags), quick stats | `apps/web/src/app/dashboard/[serverId]/mod/page.tsx` |
| 5.9 | **Flags Review**: List pending flags, confirm/dismiss with reason, view evidence | `apps/web/src/app/dashboard/[serverId]/mod/flags/page.tsx` |
| 5.10 | **Member Browser**: Search members, view any profile detail, contribution breakdown | `apps/web/src/app/dashboard/[serverId]/mod/members/page.tsx` |
| 5.11 | **Reports**: Weekly report generator, export, mod activity log | `apps/web/src/app/dashboard/[serverId]/mod/reports/page.tsx` |
| **Admin Panel** |||
| 5.12 | **Admin Home**: Server health metrics, top contributors, recent score events | `apps/web/src/app/dashboard/[serverId]/admin/page.tsx` |
| 5.13 | **Server Config**: Channel type assignments, scoring weight sliders (±10%), decay rate, tier thresholds, role mappings | `apps/web/src/app/dashboard/[serverId]/admin/config/page.tsx` |
| 5.14 | **Billing**: Stripe integration, current plan, upgrade/downgrade, invoices | `apps/web/src/app/dashboard/[serverId]/admin/billing/page.tsx` |
| 5.15 | **Audit Log**: Full immutable history of all admin/mod actions | `apps/web/src/app/dashboard/[serverId]/admin/audit/page.tsx` |
| 5.16 | **Danger Zone**: Score history reset (24h delay + auto-export), dcRep removal | `apps/web/src/app/dashboard/[serverId]/admin/danger/page.tsx` |
| **Setup Wizard** |||
| 5.17 | **5-Step Setup Wizard**: Channel type assignment → Role mapping → Scoring weights review → Announcement channel → Founding member seed | `apps/web/src/app/setup/[serverId]/page.tsx` |
| **Notifications** |||
| 5.18 | **Bell Icon**: Unread count, notification dropdown (endorsements, penalties, tier changes, appeal updates) | `apps/web/src/components/ui/notifications.tsx` |
| **Design System** |||
| 5.19 | Design system: Tier colors, score breakdown bars, charts (30-day line), profile cards, leaderboard tables, archetype icons, badge icons | `apps/web/src/components/ui/`, `apps/web/src/styles/globals.css` |

**Verification**: All pages render correctly, data flows from DB, proper auth guards on mod/admin panels, opt-out respected, responsive on mobile.

---

### Phase 6: Onboarding + Billing + Notifications

> **Goal**: End-to-end user flows complete.

| # | Task | Files |
|---|---|---|
| 6.1 | **"Add to Server" OAuth2 flow**: bot + applications.commands scopes, server selection, redirect to setup wizard | Landing page + API routes |
| 6.2 | **Setup Wizard Backend**: Save channel configs, role mappings, weights, announcement channel, founding member seeds | API routes + DB queries |
| 6.3 | **Bot Welcome Message**: Posts in configured channel on setup completion | `apps/bot/src/events/` |
| 6.4 | **Member First Interaction**: Ephemeral embed on first slash command (score, tier, how dcRep works, web app link) | `apps/bot/src/commands/` |
| 6.5 | **30-day Lookback**: On install, backfill contribution data from message history (up to 30 days) | `apps/bot/src/workers/backfill.ts` |
| 6.6 | **Stripe Integration**: Checkout sessions, webhook handling, plan enforcement (member count limits, feature gating) | `apps/web/src/app/api/webhooks/stripe/route.ts`, `apps/web/src/lib/stripe.ts` |
| 6.7 | **Plan Enforcement Middleware**: Check plan limits on scoring operations, soft paywall on paid features | Middleware + API guards |
| 6.8 | **Data Export**: CSV export for members (own data) and admins (full server) | `apps/web/src/app/api/export/route.ts` |
| 6.9 | **Data Deletion Flow**: Member requests deletion → 30-day processing → full purge + leaderboard removal | API routes + cleanup worker |
| 6.10 | **In-Channel Notifications**: Configurable #dcrep-updates channel posts (weekly leaderboard summary, top contributor shoutout, tier milestones) | `apps/bot/src/workers/notification-worker.ts` |

**Verification**: Full server onboarding flow works end-to-end. Stripe payments process. Data export downloads correctly. Deletion request queued.

---

### Phase 7: Polish, Edge Cases, and Deployment

> **Goal**: Production-ready with all edge cases handled.

| # | Task | Files |
|---|---|---|
| 7.1 | **Edge Cases** (all 25 from spec §16): Implement and test every scenario | Across all packages |
| 7.2 | **Rate Limiting**: API rate limits, Discord API rate limit handling, endorsement caps | Middleware + bot utils |
| 7.3 | **Error Handling**: Graceful degradation on Discord API outage (local queue), database connection issues, Stripe webhook failures | All apps |
| 7.4 | **Data Retention Enforcement**: Active data retention, 90-day inactive anonymization, 30-day post-removal deletion | `apps/bot/src/workers/cleanup-worker.ts` |
| 7.5 | **Performance Optimization**: Database indexes, query optimization, Redis caching for hot paths (leaderboards, active scores) | `packages/db/` |
| 7.6 | **Security Audit**: RLS policies, input sanitization, CSRF protection, session security, audit log immutability | All apps |
| 7.7 | **SEO**: Meta tags, OG images for profile sharing, structured data | `apps/web/` |
| 7.8 | **Deployment**: Vercel (web), Railway (bot), Supabase (DB), Upstash (Redis), Stripe (billing) | CI/CD configs |
| 7.9 | **Monitoring**: Error tracking (Sentry), uptime monitoring, score computation health checks | All apps |
| 7.10 | **Documentation**: README, deployment guide, environment setup guide | Root docs |

**Verification**: All 25 edge cases pass. Load testing confirms performance. Security checklist complete. Deployed to staging environment.

---

## User Review Required

> [!IMPORTANT]
> **Tech Stack Confirmation**: The plan uses **Next.js + PostgreSQL (Supabase) + Redis (Upstash) + Stripe**. If you have preferences for different services (e.g., PlanetScale instead of Supabase, or a different hosting provider), please specify before I begin.

> [!IMPORTANT]
> **Discord Application**: You will need to create a Discord Application at [discord.com/developers](https://discord.com/developers) and provide:
> - Bot Token
> - Client ID
> - Client Secret
> - Redirect URI for OAuth2
> 
> Do you already have these, or should I include setup instructions?

> [!WARNING]
> **Scope**: This is a **large product** (24-page spec). Even with aggressive development, each phase will take significant time. I recommend we build **Phase 1 → Phase 2 → Phase 4 (bot basics)** first to get a working bot in a test server, then layer on the web app and remaining features.

## Open Questions

1. **Database Hosting**: Do you have a Supabase account, or would you prefer a different PostgreSQL host (Neon, Railway, local Docker)?
2. **Domain**: Do you own `dcrep.app` or another domain for the web app?
3. **Discord Bot Token**: Have you already created a Discord Application, or do you need guidance?
4. **Stripe Account**: Do you have a Stripe account for payment processing, or should we use test mode only?
5. **Deployment Preference**: Vercel + Railway, or would you prefer everything on a single platform (e.g., all on Railway, all on Fly.io)?
6. **Should I start building immediately from Phase 1**, or would you like to adjust the plan first?
