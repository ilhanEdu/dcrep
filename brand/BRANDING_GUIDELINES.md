# dcRep - Branding Guidelines

> **Purpose of this file:** A self-contained context file for any LLM, designer, or collaborator working on dcRep content. Drop this file into any AI tool's context window and the output will be on-brand.

---

## Brand Identity

| Element | Value |
|---|---|
| **Product name** | dcRep |
| **Tagline** | Reputation that rewards quality, not noise. |
| **One-liner** | A reputation layer for Discord communities. |
| **Competitive wedge** | MEE6 measures noise. dcRep measures signal. |
| **Website** | dcrep.xyz |
| **Founder / Handle** | @ilhanEdu on X |
| **Product status** | Live · 65 unit tests passing |

---

## Logo Usage

- Name is always written as **dcRep** - lowercase "dc", capital "R", lowercase "ep"
- Never: DCRep · DC Rep · Dcrep · dc rep · DCREP
- Logo file: `dcRep-logo.png` (96×96, PNG with transparency)
- Banner file: `dcRep-x-banner.png` (X/Twitter banner)
- Do not stretch, recolor, or add effects to the logo
- Minimum clear space around logo: equal to the height of the "d" in the wordmark

---

## Color Palette

### Primary Colors

| Name | Hex | Usage |
|---|---|---|
| **Brand Blue** | `#5b8def` | Primary CTA, links, highlights, Contributor tier |
| **Deep Background** | `#0d0d10` | Default card/post backgrounds |
| **Surface Dark** | `#111118` | Secondary backgrounds, panels |
| **Off-White** | `#e8e8f0` | Primary body text on dark backgrounds |
| **Pure White** | `#ffffff` | Headlines, high-emphasis text |

### Accent / Tier Colors

| Tier | Color | Hex |
|---|---|---|
| Observer | Grey | `#8b8d98` |
| Contributor | Blue | `#5b8def` |
| Regular | Green | `#3aa675` |
| Trusted | Teal | `#2bb3c0` |
| Veteran | Purple | `#a06bd4` |
| Expert | Orange | `#e0913a` |
| Legend | Gold | `#e0c64a` |

### Semantic Colors

| Use | Hex |
|---|---|
| Success / positive | `#3aa675` (Regular green) |
| Warning / flag | `#e0913a` (Expert orange) |
| Danger / penalty | `#e05a5a` (muted red) |
| Neutral | `#8b8d98` (Observer grey) |

### Gradient

Primary hero gradient (dark to blue):
```css
background: linear-gradient(135deg, #0d0d10 0%, #0d1a2e 50%, #0d0d10 100%);
```

Accent highlight:
```css
background: linear-gradient(90deg, #5b8def, #2bb3c0);
```

---

## Typography

### Fonts

| Role | Font | Weight | Usage |
|---|---|---|---|
| **Display / Hero** | Inter | 800 ExtraBold | Large headlines, stat numbers |
| **Headings** | Inter | 700 Bold | Section headers, card titles |
| **Body** | Inter | 400 Regular | Body copy, descriptions |
| **Code / Mono** | Geist Mono / JetBrains Mono | 400 | Formula display, technical content |
| **Labels / Captions** | Inter | 500 Medium | Badges, tier labels, small UI text |

### Type Scale (for image/card production)

| Element | Size | Weight |
|---|---|---|
| Hero number (stat card) | 72–96px | 800 |
| Post headline | 48–64px | 700 |
| Body copy (card) | 18–22px | 400 |
| Caption / label | 13–15px | 500 |
| Formula display | 28–36px mono | 400 |

### Rules

- Headlines: sentence case (not title case). "Reputation that rewards quality" not "Reputation That Rewards Quality"
- Lowercase for social copy by default
- ALL CAPS only for single-word emphasis
- Never use decorative or display fonts - Inter is the only allowed sans-serif
- Formula always set in monospace: `Q×0.35 + V×0.30 + I×0.20 + C×0.15`

---

## Voice & Tone

### Personality

| Trait | What It Means |
|---|---|
| **Direct** | Says the thing. No warm-up. |
| **Tired of the problem** | Seen the dysfunction too long. Built the fix. |
| **Certain** | Confident without shouting. Not humble, not aggressive. |
| **Dry** | Humor through understatement, not punchlines. |
| **Precise** | Numbers over words. Specifics over vague claims. |

### Writing Rules

1. Short sentences. One idea per line.
2. Lowercase by default. ALL CAPS = one word only, only when genuinely needed.
3. Numbers always numerals: 65 not sixty-five. $19/mo not nineteen dollars a month.
4. Lead with the most interesting thing. Context comes after, if at all.
5. Hard line breaks between thoughts. This is not paragraph writing.
6. Never start with setup. The hook is the first word.

### Word Bans (never use)

`game-changer` · `unlock` · `leverage` · `genuinely` · `honestly` · `straightforward` · `revolutionary` · `disruptive` · `seamless` · `robust` · `holistic` · `comprehensive` · `excited to announce` · `hope this helps` · `let me know your thoughts` · `Great question` · `Certainly` · `I'll help you with that`

### Approved Phrases

| Phrase | Context |
|---|---|
| "Reputation that rewards quality, not noise." | Brand promise - use often |
| "MEE6 measures noise. dcRep measures signal." | Competitive positioning |
| "Trust is the product." | Anti-gaming context |
| "We never train a model. We brief one." | AI judge context |
| "The math is public." | Transparency |
| "You don't have to agree with the team to score. You have to be useful." | Sycophancy problem |
| "90-day backfill." | Acquisition hook |
| "The leaderboard finally shows the truth." | Outcome statement |
| "Passive bot." | Zero-babysit ops |
| "Measure the wrong thing and the community optimizes for the wrong thing. Every time." | Root cause |

---

## Social Media Formatting

### X (Twitter)

- Single posts: max 280 characters
- Threads: numbered sections, each self-contained
- No external links in tweet body - put in replies or thread ends (links cut organic reach ~50%)
- Max 2 hashtags - 3+ triggers spam filters. Use only when relevant.
- No engagement bait ("drop a 🔥 if you agree")
- Emoji: only for crypto-native audience where it's standard. None for dev/technical audience.
- Line breaks between thoughts - no wall-of-text posts

### Image Specs (X)

| Format | Dimensions | File |
|---|---|---|
| Feed post (landscape) | 1200 × 675px | JPG or PNG |
| Feed post (square) | 1080 × 1080px | JPG or PNG |
| Profile banner | 1500 × 500px | JPG or PNG |
| Profile picture | 400 × 400px | PNG with transparency |

---

## Visual Design Principles

### Dark-first

All dcRep visuals use dark backgrounds by default. The product UI is dark. The brand is dark. Light-mode visuals are not part of the brand.

### Minimal

No gradients on text. No drop shadows unless subtle. No decorative elements unless they serve a purpose. White space is intentional - don't fill it.

### Data-led

dcRep has numbers. Use them. A stat card with one large number is more powerful than an illustrated scene. Charts and tables fit the brand. Abstract illustrations do not.

### Premium but not corporate

Think: Vercel, Linear, Raycast. Not Salesforce, HubSpot, or MailChimp. The aesthetic is developer-native - dark, precise, confident.

---

## Image Prompt Templates

Use these as starting points when generating visuals for dcRep content.

### Stat Card
```
Dark card on near-black background (#0d0d10). Single large number "[NUMBER]" centered in Inter ExtraBold 96px, white (#ffffff). Label "[LABEL]" beneath in Inter Regular 18px, muted grey (#8b8d98). Subtle blue glow border (#5b8def, 20% opacity). No logo. No decorative elements. Ultra-minimal. 1200x675px.
```

### Formula Display Card
```
Dark background (#111118). Center: the formula "Q×0.35 + V×0.30 + I×0.20 + C×0.15" in Geist Mono, white, 36px. Below: "= your reputation score (0–1,000)" in Inter Regular 18px, muted grey. Small dcRep wordmark bottom-right in white. 1200x675px. No gradients. Sharp, technical.
```

### Tier Progression Bar
```
Dark background (#0d0d10). Horizontal tier bar showing 7 segments left to right: Observer (#8b8d98), Contributor (#5b8def), Regular (#3aa675), Trusted (#2bb3c0), Veteran (#a06bd4), Expert (#e0913a), Legend (#e0c64a). Each segment labeled with tier name below in Inter Medium 14px white. Title above: "Observer → Legend" in Inter Bold 28px white. 1200x675px. Clean, minimal.
```

### Comparison Card (dcRep vs MEE6)
```
Dark card (#111118). Two columns. Left header "MEE6" in red (#e05a5a), right header "dcRep" in blue (#5b8def). Each column lists 3 contrast points. Left column items in muted red/grey. Right column items in blue/white. Divider line between columns. Bottom: "MEE6 measures noise. dcRep measures signal." in Inter Bold white. 1080x1080px.
```

### Anti-Gaming Checklist Card
```
Dark card (#0d0d10). Title: "8 anti-gaming modules" in Inter Bold 28px white, top-left. Numbered list below, each item 2 lines: module name in white Inter Medium 16px, brief description in grey (#8b8d98) Inter Regular 14px. Small warning icon (orange #e0913a) before each number. Bottom: "trust is the product." in Inter Regular italic 15px muted. 1080x1080px.
```

### Leaderboard Mockup
```
Dark UI mockup of a Discord bot leaderboard. Table rows showing 5 members: Rank number (gold for #1), username placeholder, tier badge (colored per tier), score number. Header row: "server leaderboard" in Inter Bold white. Background: deep dark (#0d0d10). Row highlights alternating between #111118 and #0d0d10. Blue accents (#5b8def) on borders and score column. Looks like a real web UI. 1200x675px.
```

---

## Content Pillars

Every post should belong to one of these pillars:

| Pillar | Frequency | What It Contains |
|---|---|---|
| **Problem** | 2x/week | The dysfunction in Discord reputation systems - sycophancy, favoritism, noise |
| **Product** | 2x/week | Features, formula, anti-gaming, how it works |
| **Social proof** | 1x/week | Milestones, installs, scores, real community data |
| **Education** | 1x/week | Threads, explainers, how reputation systems should work |
| **Positioning** | 1x/week | dcRep vs MEE6, why quality > volume, competitive framing |

---

## Target Audience Profiles

### Crypto / DAO Discord Admin

- Runs a token project, DAO, or DeFi protocol on Discord
- Has lived through sybil attacks, fake reputation, airdrop farming
- Pays in stablecoins, comfortable on-chain
- Cares about: sybil resistance, contributor fairness, whitelist integrity
- Language to use: "sybil-resistant," "on-chain verified," "contributor scoring"
- Post times: UTC 14:00–18:00 (US afternoon, overlaps EU and APAC evening)

### SaaS / Dev Support Server Admin

- Runs Discord for a developer tool, open-source project, or indie product
- Needs to identify who actually answers support questions
- Wants to recruit mods and community champions from real contributors
- Cares about: accuracy, transparency, no-maintenance ops
- Language to use: "find your best contributors," "build your mod team," "90-day backfill"
- Post times: UTC 13:00–17:00 weekdays

### Large Creator / Education Server Admin

- Runs a big Discord for a creator, course, or community
- Mods are overwhelmed; needs a trusted shortlist
- Less technical; UX and simplicity matter
- Language to use: "know who to trust," "surface your community's quiet experts," "passive bot"

---

## Do Not Target

Generic social Discord servers. Gaming Discord servers. Communities that want gamified XP. These users will never pay and content targeting them dilutes the brand signal.

---

## Objection Quick Reference

| Objection | Response |
|---|---|
| "Isn't this just MEE6?" | MEE6 rewards volume. dcRep rewards substance. Opposite goals. |
| "Can't people game it?" | 8 anti-gaming modules. You can't farm a score by trading favors. |
| "The AI is a black box." | Every AI score stores a one-sentence reason. The brain is inspectable DB state. |
| "My community isn't technical." | Thresholds configurable. AI brain lets each server define quality in its own words. |
| "Why trust the score?" | Same pure-function package in bot and web. 65 tests. Formula is public. |
| "How fast do I see value?" | 90-day backfill. 5 minutes after setup, you see your real top contributors. |
| "Is it free?" | Free tier: 500 members, full scoring, all bot features. Paid from $19/mo. |

---

## Numbers to Know

| Metric | Value |
|---|---|
| Score range | 0–1,000 |
| Formula | Q×0.35 + V×0.30 + I×0.20 + C×0.15 |
| Unit tests | 65 passing |
| Anti-gaming modules | 8 |
| Tiers | 7 |
| Archetypes | 7 |
| Badges | 8 |
| Slash commands | 10 |
| Gateway events tracked | 12 |
| Background workers | 7 |
| Backfill window | 90 days |
| Decay grace period | 14 days |
| Decay rate | −2 pts/day |
| Free tier members | 500 |
| Community plan | $19/mo · 5,000 members |
| Pro plan | $49/mo · 50,000 members |
| Enterprise | $199/mo · unlimited |
| Bot hosting cost | ~$2–3/month |

---

> This file is a context document. Drop it into any LLM session alongside SOCIAL_TEAM_MASTER.md for full brand-aware output. Last verified: 2026-07-23.
