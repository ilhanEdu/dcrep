# dcRep documentation

Engineering documentation. Product and brand material lives in
[`../brand/`](../brand/); go-to-market copy lives in [`../marketing/`](../marketing/).

## Start here

| Document | What it covers |
|---|---|
| [DCREP_CHEATSHEET.md](DCREP_CHEATSHEET.md) | Fast recall — pitch, scoring formula, pricing, objections |
| [dcRep_MASTER_FILE.md](dcRep_MASTER_FILE.md) | The long version — schema, edge cases, env vars, roadmap |

## Deployment

| Document | What it covers |
|---|---|
| [deployment/DEPLOYMENT.md](deployment/DEPLOYMENT.md) | General deploy guide |
| [deployment/AWS_DEPLOYMENT.md](deployment/AWS_DEPLOYMENT.md) | SST/AWS runbook for the web app |

The Discord bot deploys separately to Fly.io — it is an always-on Gateway
websocket client, so it does not belong on Lambda. See [`../fly.toml`](../fly.toml).

## Specs and plans

| Document | What it covers |
|---|---|
| [specs/EDGE_CASES.md](specs/EDGE_CASES.md) | Behaviour the scoring engine must get right |
| [specs/implementation-plan.md](specs/implementation-plan.md) | Original build plan |
| [specs/PHASE2_AI_SPEC.md](specs/PHASE2_AI_SPEC.md) | AI-judge design (shadow mode → blend) |
| [specs/AUDIT_AND_UPGRADE_PLAN.md](specs/AUDIT_AND_UPGRADE_PLAN.md) | Audit findings and upgrade sequencing |

## Repository layout

```
apps/bot        Discord bot — owns scoring, anti-gaming, roles, workers
apps/web        Next.js dashboard + public profiles
packages/db     Drizzle schema, queries, migrations
packages/scoring, anti-gaming, ai-judge, shared    pure logic, unit-tested
```

Agent instructions live in [`../CLAUDE.md`](../CLAUDE.md) at the repository root,
where the tooling expects to find them.
