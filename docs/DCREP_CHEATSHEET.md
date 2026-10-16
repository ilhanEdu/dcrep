# dcRep - Founder Cheat Sheet

> Fast-recall companion to [dcRep_MASTER_FILE.md](dcRep_MASTER_FILE.md). Use the master file for depth; use this to answer quickly on a call, in a DM, or on stage. Last verified against code: 2026-07-05.

---

## The one-liners

- **What is it:** "A reputation layer for Discord that scores members on the *substance* of what they contribute - not how much they post."
- **The whole idea:** "Reputation that rewards quality, not noise."
- **The wedge:** "MEE6 measures noise. dcRep measures signal."
- **How it's different:** Passive bot, transparent public math, anti-gaming on day one. No XP-for-spam.
- **Status:** Live at dcrep.xyz. 65 unit tests passing, all typechecks pass.

---

## The 3 problems it solves (+ the comeback for each)

1. **Sycophancy** - people agree to get something, not because ideas are good. → "You don't have to agree with the team to score. You have to be useful."
2. **Favoritism** - reputation borrowed from *other* servers; who-you-know beats what-you-say. → dcRep only counts what you do *inside this server*.
3. **Noise buries signal** - a great answer gets buried under 10,000 "gm"s, and most bots reward the gm-spammer. → dcRep scores substance, so the person who wrote the thing everyone needed rises.

**Root cause line:** "The problem isn't the people. It's what we measure. Reward noise, you get noise."

---

## The scoring formula (memorize this)

```
Base  (0–100)   =  Q×0.35  +  V×0.30  +  I×0.20  +  C×0.15
Final (0–1000)  =  clamp( Base×10 − penalties , 0 , 1000 )
```

| Comp | Weight | Measures | One-liner |
|---|---|---|---|
| **Q** Quality | 35% | Substance - depth, code, links, structure | "Is the message actually useful?" |
| **V** Validation | 30% | Peer + mod endorsements, tier-weighted | "Do trusted people vouch for it?" |
| **I** Impact | 20% | Does it move conversations / unblock people | "Did it change anything?" |
| **C** Consistency | 15% | Sustained participation over 30 days | "Do they show up reliably?" |

- Weights are admin-adjustable **±10% on paid plans**.
- Low-effort messages (`gm`, `+1`, `lol`, `<80 chars`) score ~8/100 on Q; substantive base is 45 + structure bonuses.
- Channel multipliers: help ×1.25, resources ×1.20, showcase ×1.15, discussion ×1.0, general ×0.6, excluded ×0.

---

## The 7 tiers

Observer (0) → Contributor (100) → Regular (250) → Trusted (400) → Veteran (550) → Expert (720) → Legend (870). Thresholds configurable per server; tier changes auto-sync Discord roles + DM the member.

---

## The 8 anti-gaming modules (rattle these off)

1. **Reaction trading** - mutual reactions between two people → weights → 0.1, −20
2. **Endorsement rings** - A→B→C→A cycles → weights zeroed, 30d cooldown, −30
3. **Sybil detection** - brand-new accounts endorsing same target → weight 0.2, −50
4. **Spam burst** - 10+ short msgs in 5 min → cooldown, −15
5. **Content duplication** - ≥80% similarity in 7 days → dupes score 0, −5
6. **Channel flooding** - spamming one channel → diminishing returns, −5
7. **Mod/admin abuse** - self-endorse blocked, repeat mod endorsements flagged, immutable audit log
8. **Fake-helpful reply** - "helpful" replies below substance bar → validation halved

**The point:** trust is the product. 8 detectors shipped on day one, before user count justified it.

---

## Pricing (at a glance)

| Plan | Price | Members | Headline |
|---|---|---|---|
| Free | $0 | 500 | Full heuristic scoring + leaderboard; AI judge via **your own API key** |
| Community | $19/mo | 5,000 | Platform AI quality judge, anti-gaming dashboard, custom weights, data export |
| Pro | $49/mo | 50,000 | + AI **member insights** for mods, priority support |
| Enterprise | $199/mo | Unlimited | Everything |

- **BYOK (bring your own key) is free on every tier** - admin pays their own provider.
- **Payments:** Stripe (fiat) + non-custodial crypto (USDC on Ethereum / USDT on BSC, verified on-chain, straight to project wallet).
- **Billing is off by default** (`BILLING_ENABLED=false`) → everything unlocked, free for everyone.

---

## The AI judge ("Server Brain") in 30 seconds

- Every server gets a **brain**: plain-English "what we value / what earns nothing" + up to ~20 teach-by-example 👍/👎 messages.
- **"We never train a model. We brief one."** Each call = locked platform rules + the server brain + the fenced (untrusted) message → `{score 0-100, reason}`.
- Blend when enabled: `Q = heuristic×0.3 + ai×0.7`. AI only ever touches the **Q** component - V/I/C and penalties are untouched.
- **Cost:** small server <$0.30/mo, busy ~$2–3/mo, huge ~$10–15/mo (cheap model, ~70–80% of messages filtered out before the AI ever sees them).
- **Currently shadow mode** - verdicts stored for comparison, blend flips on per-server after eval.

---

## Common objections → answers

- **"Isn't this just MEE6?"** → MEE6 rewards volume (more messages = more XP). dcRep rewards substance and actively penalizes spam. Opposite goal.
- **"Can't people game it?"** → 8 anti-gaming modules run before *and* after scoring, and they can't be "taught away" by the AI brain. Reaction-trading, endorsement rings, sybils, spam - all caught.
- **"Is the AI a black box?"** → No. The math is public, and every AI score stores a one-sentence reason the admin can read. The brain is inspectable DB state, not opaque weights.
- **"My community isn't technical - will it punish us?"** → Thresholds and low-effort pattern lists are configurable; the AI brain lets each server define quality in its own words.
- **"Why should I trust the score?"** → Same pure-function scoring package runs in the bot and the web app, so scores can never drift. 65 unit tests cover it.
- **"How fast do I see value?"** → 90-day backfill: invite the bot, ~5 minutes later see your real top contributors.

---

## Architecture in one breath

Discord Gateway → **bot** (discord.js v14 on Fly.io, runs under `tsx`) → imports pure **@dcrep/scoring** + **@dcrep/anti-gaming** + **@dcrep/ai-judge** packages → **PostgreSQL** (Supabase, Drizzle ORM) → **web app** (Next.js 14 on Vercel) imports the *same* scoring packages. Crypto payments settle on-chain.

**Why a monorepo:** the scoring engine is one source of truth in code - bot and web can't disagree.

---

## Who pays (and who doesn't)

- **Pays:** crypto/DAO communities (sybil-resistant contributor ranking for whitelists/airdrops), SaaS/dev support servers (find who actually answers questions), large creator/education servers (mods need a trustworthy shortlist).
- **Won't pay:** generic social/gaming servers - happy with free XP bots. Don't chase them.

---

## The web app (what's actually built)

- **Public:** `/`, `/pricing`, `/crypto` (crypto landing), `/u/[userId]` (profiles), `/s/[serverId]` (leaderboards), `/waitlist`.
- **Docs (10 pages):** `/docs/quickstart`, `/scoring`, `/tiers`, `/archetypes`, `/fairness`, `/commands`, `/plans`, `/privacy`, `/faq`, `/admin`.
- **Member:** `/dashboard`, `/dashboard/settings`, `/dashboard/[serverId]`.
- **Mod panel:** flag review queue, member drill-down.
- **Admin panel:** config (channels/weights/decay/tiers/roles), billing, immutable audit log, danger zone (24h-delayed reset, bot removal), the **Brain** teach page.
- **Platform admin (`/admin`):** free comps, blocklist, promo codes, activation funnel analytics.
- **Setup wizard:** 5 steps - channel types → roles → weights → announcement channel → founding-member seed.

---

## Numbers worth having memorized

- Score range **0–1000**, base **0–100**, 4 components each **0–100**.
- **65** unit tests. **8** anti-gaming modules. **7** tiers. **7** archetypes. **8** badges.
- **12** Discord Gateway events. **10** slash commands. **7** background workers.
- Decay: **−2/day** after a **14-day** grace period, tier-floor protected, pausable via vacation mode.
- **90-day** message backfill on setup.

---

## What NOT to say (brand voice)

Never use: "game-changer", "unlock", "leverage", "genuinely", "honestly", "straightforward", "Great question", "I'll help you with that". Short sentences, numbers over words, lead with the most interesting fact.

---

> For the full story - DB schema, all 25 edge cases, every env var, security findings, deployment, roadmap - see [dcRep_MASTER_FILE.md](dcRep_MASTER_FILE.md).
