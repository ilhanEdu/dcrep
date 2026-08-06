# dcRep — Full Audit & Upgrade Plan

*Audited 2026-07-02. Covers: web app (Next.js/Vercel), bot (discord.js/Fly), scoring + anti-gaming packages, DB layer, billing (Stripe + crypto), deployment, and market positioning. Typecheck and all 65 unit tests pass. Nothing was changed — this is the plan.*

---

## Part 1 — Honest market assessment: is there a need?

**Yes, but it is narrower than "every Discord server," and your current setup makes it impossible for anyone to discover or try the product. "I posted and nobody cared" is a distribution failure, not proof the need doesn't exist.**

### Who actually has this problem
Volume-based XP bots (MEE6, Arcane, Tatsu, ProBot) dominate and they all reward *noise*. The people who genuinely feel that pain:

1. **Support/dev communities** (SaaS, open-source, indie tools) — they need to find who actually answers questions, to recruit mods and community champions.
2. **Crypto/DAO communities** — they need sybil-resistant contributor ranking for whitelists, airdrops, contributor rewards. They also *actually pay*, and your crypto-native billing already matches their habits.
3. **Large creator/education servers** — mods drown; they need a shortlist of trustworthy members.

Generic social/gaming servers will not pay for this. They're happy with free XP bots.

### Why nobody responded to your post
- **The product is behind a closed-beta waitlist** (`isServerApproved` gate pauses all scoring until you manually approve). A curious admin who clicks through cannot experience the product. Closed beta + zero brand = zero conversions.
- **Not listed where admins look.** Discord admins find bots on top.gg, discord.bots.gg, and the Discord App Directory — not on X. There is no listing.
- **The pitch is a feature, not an outcome.** "Reputation scoring with Q·V·I·C math" is your implementation. The admin's job-to-be-done is: *"show me who my best members are so I can promote/reward them, and keep spammers from gaming ranks."* Sell the shortlist, not the formula.
- **Cold start:** value appears only after weeks of scoring (the 90-day backfill helps a lot — lead with it: "see your real top contributors 5 minutes after inviting the bot").
- **One post is not a test.** Realistic validation = 15–20 direct conversations with admins of 1k+ member servers + 10 design-partner installs.

### Verdict
The wedge is real: **"MEE6 measures noise. dcRep measures signal."** No incumbent owns quality-based reputation. But the current moat (regex heuristics for "quality") is thin — the durable version of this product uses LLM evaluation for quality, which incumbents haven't shipped and which is now cheap enough to be viable (see Phase 2). Profitability is achievable at small scale ($19–49/server) if you focus on communities that pay: dev-tool servers and crypto communities.

---

## Part 2 — Audit findings

### A. Security

| # | Sev | Finding | Where |
|---|-----|---------|-------|
| S1 | **HIGH** | **Stale admin privileges for up to 30 days.** Guild permissions are captured in the JWT once at sign-in (`jwt` callback) and trusted for the whole 30-day session. An admin who is demoted/kicked/banned from a Discord server keeps full dcRep web admin (config, billing, danger zone, score reset) until they happen to re-login. | `apps/web/src/lib/auth.ts:57-77`, `apps/web/src/lib/session.ts:52` |
| S2 | **HIGH** | **Rate limiting is a no-op in production.** The limiter is an in-memory `Map` per process; on Vercel serverless every lambda instance has its own map and cold starts reset it. All "rate-limited" routes (crypto create/verify, checkout) are effectively unthrottled. The code comment acknowledges this — but it's live now. | `apps/web/src/lib/rate-limit.ts` |
| S3 | **MED** | **`/api/waitlist` has no rate limit or bot protection at all.** Anyone can script-fill your waitlist table and spam your private Discord alert webhook. | `apps/web/src/app/api/waitlist/route.ts` |
| S4 | **MED** | **Stripe webhook has no timestamp tolerance.** Signature is verified but `t=` is never checked, so a captured webhook can be replayed forever — e.g. replaying an old `customer.subscription.updated (active)` re-activates a canceled sub. Stripe recommends a 5-minute tolerance. | `apps/web/src/app/api/webhooks/stripe/route.ts:15-27` |
| S5 | **MED** | **Expired crypto invoices remain payable, and their unique amounts can be re-issued.** `verify` checks `status === 'paid'` but never `expiresAt`. Meanwhile `pendingInvoiceAmounts` presumably excludes expired invoices, so a new invoice can collide with an old-but-still-verifiable one → two invoices bound to the same exact amount, defeating the exact-amount binding in an edge case. | `apps/web/src/app/api/billing/crypto/verify/route.ts:41-46`, `create/route.ts:107` |
| S6 | LOW | Crypto verify: two *different* invoices verified concurrently both stack subscription time (read-then-write on `currentPeriodEnd`, no transaction). The same-hash race is already covered by the `tx_hash` UNIQUE constraint — good. | `verify/route.ts:69-82` |
| S7 | LOW | `upsertSubscription` from the crypto path overwrites `stripeCustomerId`/`stripeSubscriptionId` with `null`, breaking future `serverIdByStripeCustomer` lookups if a server ever mixes payment rails. | `packages/db/src/queries/web.ts:542-563` |
| S8 | LOW | Payout wallet is hardcoded in source. If the repo ever goes public, swapping it via a PR/compromise redirects revenue silently. Move to env + startup assertion. | `apps/web/src/lib/crypto.ts:13` |

Things that are genuinely good: env files are untracked; `tx_hash` has a DB unique constraint; exact-amount invoice binding + block-timestamp check against borrowed hashes is a solid design; CSRF origin checks on mutating routes; platform-admin allowlist is clean; Stripe metadata is set on both session and subscription.

### B. Privacy / legal (this can kill the product at scale)

| # | Sev | Finding |
|---|-----|---------|
| P1 | **HIGH** | **Raw message content of every member is stored in Postgres** (`contributions.content`) — that's fine for 30 days *if* the anonymization worker runs. It very likely never runs (see R1): the retention promise in your own docs is currently not being kept. |
| P2 | **HIGH** | **Public web profiles expose message snippets and scores to the open internet by default** (`/u/{discordUserId}` — "best contributions" include content snippets; export CSV also carries snippets). Members never consented; opt-*out* isn't enough for GDPR-ish comfort, and server owners will get member complaints. Make public profiles opt-in per member, or strip snippets from public views and show them only to the member themselves + mods. |
| P3 | MED | Scoring members who never interacted with the bot is inherent to the model, but you need a visible `/privacy` command + first-message notice per member (DM or channel notice) to be defensible. The docs pages exist; in-Discord disclosure doesn't. |

### C. Reliability / correctness bugs

| # | Sev | Finding | Where |
|---|-----|---------|-------|
| R1 | **CRITICAL** | **All daily/weekly/monthly jobs silently never run if the bot restarts within 24h.** `startScheduler` uses `setInterval(dailyTick, DAY_MS)` with no initial run and no persisted last-run time; `lastDigestRun`/`lastArchetypeRun` are reset to `Date.now()` on every boot. Any deploy or Fly restart inside 24h resets the clock — so **score decay, content anonymization (P1), deletion-request purges, plan-expiry downgrades, DM summaries, weekly digests, and archetypes have plausibly never executed in production.** | `apps/bot/src/workers/scheduler.ts:59-76` |
| R2 | **HIGH** | Single point of failure by design: one Fly `shared-cpu-1x/512MB` VM runs gateway + all workers + recompute. No health-check restart policy (no HTTP service), memory ceiling will be hit with moderate guild count (message content cache + partials). Acceptable for beta, but backlog replay caps at 1000 (`claimRecomputeBacklog(db, 1000)`) with no loop — an outage during activity leaves scores stale until each member next acts. | `fly.toml`, `score-service.ts:58` |
| R3 | MED | `messageCreate` does ~6–8 sequential DB round-trips per message (resolve, channel config, dup-check, flood count, insert, touch, spam-burst, dup-detect). At 10–20 msg/s across guilds this saturates the DB and the single event loop. Needs batching/caching (channel config cache exists? resolve per message doesn't). | `apps/bot/src/events/messageCreate.ts` |
| R4 | MED | Stripe `checkout.session.completed` activates a plan with `currentPeriodEnd: null` (never expires until the next subscription webhook arrives; if that webhook is missed, the plan is permanent). | `webhooks/stripe/route.ts:49-60` |
| R5 | LOW | Tier-change notification body renders as *"850/1000 in Alice's server"* where Alice is the member themselves — `row.username` is the member's username, not the server name. | `apps/bot/src/services/score-service.ts:103` |
| R6 | LOW | `turbo.json` warns about missing `outputs` for test tasks; test coverage is thin where it matters most — **zero tests** for the web app (auth, billing, plan gating) and for DB queries (recompute). The 65 passing tests only cover the pure packages. | repo-wide |

### D. Product-level weaknesses (why it isn't "the final tool" yet)

1. **"Quality" is a regex.** `scoreContributionQuality` = length threshold + code-block/link/list bonuses. A 300-char pasted lorem-ipsum with a fake link outscores a short, correct answer. This is both gameable and unfair to non-technical communities — and it's the core claim of the product. (`packages/scoring/src/quality.ts`)
2. **The value is trapped in the web app.** Members live in Discord; the bot is deliberately passive. There's no shareable rep-card embed, no rich `/leaderboard` presence, no "weekly top contributors" post in the server. Nothing inside Discord makes anyone else ask "what bot is that?" — you have no viral loop.
3. **The admin's #1 outcome is missing as a first-class surface:** "give me this month's mod-candidate shortlist / members to reward" — the data exists, the product never says it.
4. **Closed beta + manual approval** contradicts a self-serve $19/mo product.
5. Impact (I) component is half-wired: `replyReferences`, `crossReferences`, `longLivedContributions` are hardcoded `0` in recompute — the docs oversell what's measured. (`packages/db/src/queries/recompute.ts:176-182`)

---

## Part 3 — Upgrade plan

### Phase 0 — Stop-the-bleeding fixes (≈1 week of work)

*Everything here is a prerequisite for asking anyone to trust or pay for the product.*

1. **Fix the scheduler (R1).** Persist `last_run_at` per job in a `job_runs` table; on boot, run any job whose interval has elapsed; keep the interval timer as the steady-state driver. (Alternative: Fly cron-style scheduled machine, but persisted last-run is simpler and host-agnostic.)
2. **Move rate limiting to Upstash Redis (S2)** — Vercel-friendly, free tier is plenty. Apply to crypto create/verify, checkout, waitlist, notifications.
3. **Waitlist abuse guard (S3):** rate limit by IP + a honeypot field (captcha not needed at current traffic).
4. **Refresh guild permissions (S1):** re-fetch `users/@me/guilds` when the JWT is older than ~15 min (store `guildsFetchedAt` in the token; NextAuth `jwt` callback runs on every request, so this is a small change). Sensitive actions (danger zone, billing, score reset) should always re-check.
5. **Stripe webhook: enforce 5-min timestamp tolerance (S4); set a `currentPeriodEnd` fallback on `checkout.session.completed` (R4).**
6. **Crypto invoices: reject expired invoices in verify; exclude still-verifiable expired invoices from amount reuse; wrap verify's grant in a transaction (S5, S6).** Preserve `stripe*` fields in `upsertSubscription` when not supplied (S7). Move `PAYOUT_WALLET` to env (S8).
7. **Privacy defaults (P1, P2):** confirm anonymization actually runs (fixed by #1); strip content snippets from public profile pages and public export surface — show snippets only to the member themselves and server mods; add an in-server disclosure notice when the bot starts scoring (P3).
8. Fix the tier-notification copy bug (R5).

### Phase 1 — Remove adoption friction & put value inside Discord (weeks 2–4)

*Goal: a stranger can discover, install, and feel the value in under 10 minutes, with zero action from you.*

1. **Kill the manual waitlist for servers ≤ 500 members** (keep approval only for big servers if you're worried about load). Closed beta gating a product nobody knows is self-defeating.
2. **List the bot everywhere admins look:** Discord App Directory, top.gg, discord.bots.gg, with screenshots of the dashboard and the leaderboard. This alone is likely worth more than any feature.
3. **Lead with the 90-day backfill in onboarding:** "Invite → 5 minutes later, see who's actually been carrying your community for the last 3 months." That's your cold-start killer; today it's buried.
4. **Make the bot visible in Discord (the viral loop):**
   - Rich `/profile` rep-card embed (score, tier, archetype, sparkline) — shareable, branded.
   - Optional **weekly "Top contributors" post** by the bot in a channel of the admin's choice (already have digest-worker plumbing).
   - Tier-role automation is already there — surface it harder in setup.
5. **Ship the admin's outcome, not the data:** a "**Recognize**" tab in the dashboard: mod-candidate shortlist (high V+C, low flags), members-at-risk (decaying regulars), rising newcomers. This is 90% queries you already have.
6. **Instrument activation:** track invite → setup-complete → first-leaderboard-view → week-4 retention. You can't iterate on what you don't measure (PostHog free tier or plain Postgres events).

### Phase 2 — The real moat: LLM-judged quality (month 2)

> **Full build spec: [PHASE2_AI_SPEC.md](./PHASE2_AI_SPEC.md)** — server-brain
> architecture (admin-teachable, per-server persistent memory), teach-by-example
> UX, AI member insights, guardrails, cost model, eval plan, 3-week build order.

*This is what makes "the final tool for sorting good community members" true instead of a tagline, and what MEE6 can't copy with a regex.*

1. **Hybrid scoring:** keep heuristics as the cheap pre-filter; send only messages that pass a substance bar (~top 20–30%) to a small, cheap model (e.g. Claude Haiku) with a rubric: helpfulness, correctness-signal, effort, relevance → 0–100 quality. Cache by content hash. At $0.x/1k messages this fits a $19/mo price with the flooding/dedup filters you already run in front.
2. **Per-community calibration:** the rubric prompt includes the server's own description ("support server for X") so "quality" means the right thing in a cooking server vs. a Rust server. This also fixes the current bias toward code/links.
3. **Batch + budget guard:** score asynchronously via the existing recompute queue; hard monthly token budget per plan tier (free = heuristics only → *this becomes your cleanest paid-plan differentiator: "AI-judged quality"*).
4. **Finish the Impact component (D5)** — reply-references and long-lived contribution signals are already in the schema/features design; wire them or remove them from docs.
5. **Eval before shipping:** hand-label ~200 messages from 2–3 design-partner servers; require ≥0.8 agreement with your labels before flipping it on. Your pure-function scoring package makes this easy to A/B offline.

### Phase 3 — Monetization that matches who pays (month 2–3, parallel)

1. **Reposition plans around outcomes, not caps:**
   - **Free:** full scoring (heuristic), leaderboard, 1 server, 500 members — genuinely useful so listings/reviews are good.
   - **Community $19:** AI quality scoring, Recognize dashboards, anti-gaming dashboard, custom weights, weekly digest, 5k members.
   - **Pro $49:** API + CSV/webhook export (rewards/airdrop tooling), sybil reports, role automation rules, 50k members, priority support.
2. **Go where the payers are:** a "for crypto communities" landing page (sybil-resistant contributor ranking for whitelists/airdrops — your anti-gaming modules and non-custodial USDC billing are *already* the right story) and a "for dev communities" page (mod recruitment, support health).
3. **Stripe first, crypto second** in the checkout UI for non-crypto communities; keep crypto prominent on the crypto landing page.
4. **Design partners:** 10 servers, free Pro for 3 months in exchange for a testimonial + feedback calls. Testimonials feed the top.gg listing and landing page.

### Phase 4 — Scale hardening (only when >~200 servers)

- Redis/BullMQ-backed recompute queue (interface already exists for the drop-in), separate worker process from the gateway process.
- Batch/cached hot path for `messageCreate` (guild+channel config cache, buffered contribution inserts) (R3).
- Gateway sharding readiness (>2,500 guilds) and moving off a single 512MB VM (R2).
- Postgres partitioning or rollups for `contributions` (raw rows only need 30 days; keep daily aggregates for history).
- Web app integration tests for auth/billing/plan-gating (R6); a staging environment.

### What I would *not* do
- Don't build more anti-gaming modules — eight is already more than your user count justifies; the marginal one adds nothing until you have gaming attempts to study.
- Don't add more dashboard pages before the Recognize view exists — breadth isn't the gap, the headline outcome is.
- Don't spend on ads before the App Directory/top.gg listings and activation funnel exist.

### 90-day success criteria
- 50 servers installed self-serve (no manual approval), ≥40% complete setup, ≥25% still active at week 4.
- 15–20 recorded admin conversations; 10 design partners.
- 3 paying servers by day 90 (crypto or Stripe — doesn't matter which).
- Zero of the Phase-0 security/privacy items outstanding.

If after honest distribution (listings + 20 conversations + working self-serve) activation stays near zero, *then* you have real evidence about the market — today you don't, because nobody has been able to try it.
