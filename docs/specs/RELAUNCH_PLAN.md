# dcRep relaunch plan

*Written 2026-11-13 from a fresh audit of this checkout, the GitHub repo, the live domain and the database. Supersedes nothing: [AUDIT_AND_UPGRADE_PLAN.md](./AUDIT_AND_UPGRADE_PLAN.md) is still the product reasoning; this is the execution order.*

## Where things stand (measured, not assumed)

| Thing | State | Evidence |
|---|---|---|
| Local code vs GitHub | Same repo (`ilhanEdu/dcrep`, private). Local branch `chore/repo-layout` is 8 commits ahead of `origin/main`, 6 of them not pushed | `git fetch`, `git log origin/main..HEAD` |
| dcrep.xyz | Down. `HTTP 402`, `x-vercel-error: DEPLOYMENT_DISABLED` | `curl -I https://dcrep.xyz` |
| DNS | GoDaddy nameservers, pointing at Vercel | `dig NS dcrep.xyz` |
| Database | Up. Supabase Postgres 17.6, Tokyo | `/api/health` returns `db: true` |
| Data | 6 servers, 335 server members, 195 contributions | `pg_stat_user_tables` |
| Message scoring | Last scored message 2026-07-13. Nothing ingested for 4 months | `max(contributions.created_at)` |
| Bot | A bot process is alive somewhere (decay job ran 2026-11-13 11:07 UTC) but there is no `dcrep-bot` app on the logged-in Fly account | `job_runs`, `fly apps list` |
| AWS | Deploy path is written (`sst.config.ts`, runbook, `deploy.yml`) but the login session is expired and no deploy is confirmed | `aws sts get-caller-identity` |
| Typecheck | 13 of 13 tasks pass | `npm run typecheck` |
| Tests | 135 pass. 48 DB integration tests skipped (no `TEST_DATABASE_URL`) | `npm test` |
| Load test | Never run | `fly.toml` comment says so |

### July audit items: fixed vs open

Fixed in code: persisted scheduler (R1), guild permission refresh (S1), Upstash rate limiter (S2, needs keys), Stripe timestamp tolerance (S4), expired invoice rejection (S5), public profile snippets hidden (P2).

Still open:
1. Impact score is half wired. `replyReferences`, `crossReferences`, `longLivedContributions` are hard-coded `0` in `packages/db/src/queries/recompute.ts:181-184`.
2. AI judge has never judged a real server: 0 rows in `server_brains` and `brain_examples`, no `ANTHROPIC_API_KEY` in `.env`. Blend is shadow-only.
3. Env gaps locally: `UPSTASH_*`, `ANALYTICS_SALT`, `CREDENTIAL_ENCRYPTION_KEY`, `ANTHROPIC_API_KEY` are not set.
4. No sharding, no bot listing (top.gg, App Directory), waitlist gate still on.
5. No web tests beyond analytics; DB integration suite not running anywhere.

## Phase 0: bring it back online

Goal: dcrep.xyz serves again and the bot scores messages again. No feature work.

1. Push `chore/repo-layout`, merge to `main` (PR #2 is already open).
2. Web to AWS with SST, following [AWS_DEPLOYMENT.md](../deployment/AWS_DEPLOYMENT.md): `aws login`, set secrets, deploy to the CloudFront URL, run the 5 smoke tests.
3. Cut DNS over at GoDaddy only after the smoke test. Vercel project stays as rollback.
4. Bot: find where it runs today, then deploy `dcrep-bot` to Fly `nrt` from `fly.toml`, and confirm a test message produces a `contributions` row.

Needs the owner: `aws login`, secret values (typed in their own terminal), GoDaddy DNS change, Discord OAuth redirect.

## Phase 1: finish and prove the engine

1. Wire the 3 missing Impact inputs, with tests.
2. Run the DB integration suite against a throwaway database.
3. Load test bot ingest (target and result recorded in this file).
4. Run the `pre-launch-checks` security pass and fix what it finds.
5. AI judge: label an eval set from the 195 real contributions, measure agreement, then decide on blend.

## Phase 2: UI

Redesign landing, dashboard, leaderboard and profile against `brand/BRANDING_GUIDELINES.md` and the owner's taste file. Questions and references first, then build, then screenshots.

## Phase 3: get installs

Self-serve under 500 members (no manual approval), `/profile` rep-card embed, weekly top-contributors post, top.gg and App Directory listings.

## Rollback

Every phase lands as its own PR. Vercel project and current DNS stay untouched until AWS has served clean traffic for a day.
