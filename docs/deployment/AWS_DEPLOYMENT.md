# Deploying dcRep web to AWS

Replaces Vercel. The web app runs as **CloudFront + S3 + a Lambda server
function** (what Vercel does internally), provisioned by SST from
[`sst.config.ts`](../../sst.config.ts).

**The bot stays on Fly.io.** It's an always-on Discord Gateway client holding an
outbound websocket - the one workload Lambda is genuinely bad at. Nothing in
this document touches it; keep using [DEPLOYMENT.md](./DEPLOYMENT.md) §2.

---

## Cost

Sits inside AWS's **perpetual** free tiers at dcRep's traffic - not a 12-month
trial:

| Service | Always-free allowance | Expected usage |
|---|---|---|
| CloudFront | ~1 TB/mo egress, 10M requests | far below |
| Lambda | ~1M requests, 400k GB-seconds | far below |
| S3 | ~5 GB standard storage | build assets only |

Realistically **$0–2/mo**, the variable part being Route53 (~$0.50/hosted zone)
and CloudWatch log retention. Verify current allowances against your account -
AWS restructured the free tier for newer accounts in 2025.

---

## One-time setup

### 1. AWS CLI + credentials

The CLI is already installed (v2, user-local at `~/.local/share/aws-cli`, with
`~/.local/bin` on PATH via `~/.zshrc`). Authenticate in a browser:

```bash
aws login --region ap-northeast-1
```

Credentials last 12 hours and renew for up to 90 days; re-run the same command
when they expire. Confirm it worked:

```bash
aws sts get-caller-identity
```

#### `aws login` is not enough for SST

`aws login` stores its session in `~/.aws/login` and points at it with a
`login_session` key in the profile. That key is understood by the AWS CLI and
by nothing else. SST deploys through Pulumi, which resolves credentials with
the AWS SDK's shared-config chain, finds no usable entry, falls through to
querying the EC2 instance metadata service, and fails on a laptop with:

```
AWS credentials are not configured ... dial tcp 169.254.169.254:80: connect: no route to host
```

Bridge it with a second profile that shells out to the CLI for a session. The
SDK re-invokes `credential_process` whenever the short-lived session expires,
so `aws login` every 12 hours stays the only manual step. Append to
`~/.aws/config`:

```ini
[profile sst]
region = ap-northeast-1
credential_process = aws configure export-credentials --profile default --format process
```

Then prefix every `sst` command in this document with `AWS_PROFILE=sst`:

```bash
AWS_PROFILE=sst aws sts get-caller-identity
```

Do **not** put `profile: 'sst'` in `sst.config.ts`. CI authenticates by OIDC
and supplies credentials through the environment; a hardcoded local profile
name would break the deploy workflow.

### 1b. Confirm the account is actually activated

An account can authenticate before AWS has finished signing it up, and the
failure arrives later as a service error rather than an auth error:
`NotSignedUp` from S3, `OptInRequired` from CloudFormation,
`SubscriptionRequiredException` from SSM and Lambda. IAM and STS answer
normally throughout, because they do not bill - so
`aws sts get-caller-identity` succeeding proves nothing here.

The cause is an incomplete registration: no payment method, or identity and
phone verification not finished. Activation is usually minutes, occasionally up
to 24 hours. Check before trying to deploy:

```bash
AWS_PROFILE=sst aws ssm describe-parameters --region ap-northeast-1
```

An empty `Parameters` list means activated. `SubscriptionRequiredException`
means not yet, and no amount of retrying `sst deploy` will change that.

**Regions.** The server function runs in `ap-northeast-1` (Tokyo), next to
Supabase. Confirm against the `DATABASE_URL` host before changing it - the
hostname carries the region.
CloudFront certificates are issued in `us-east-1` regardless - SST handles that
automatically. The AWS Agent Toolkit is also `us-east-1`-only:

```bash
aws configure agent-toolkit --yes --region us-east-1
```

### 2. Point DATABASE_URL at Supabase's transaction pooler

**This one is not optional.** Lambda scales by running many concurrent copies of
the process, each with its own connection pool. `packages/db/src/client.ts` now
drops to `max: 1` when it detects Lambda, but the connection string still has to
be the pooler, not the direct database:

- Supabase → Project Settings → Database → Connection string → **Transaction**
  mode (port **6543**, not 5432).

Direct connections on 5432 will exhaust the instance's connection limit the
first time you get real concurrent traffic.

### 3. Set the secrets

Each is stored in SSM Parameter Store, per stage. Nothing lands in git.

```bash
AWS_PROFILE=sst npx sst secret set DatabaseUrl 'postgresql://...@...pooler.supabase.com:6543/postgres' --stage production
```

```bash
AWS_PROFILE=sst npx sst secret set NextauthSecret "$(openssl rand -base64 32)" --stage production
```

Then the rest - `NextauthUrl`, `DiscordClientId`, `DiscordClientSecret`,
`PlatformAdminDiscordIds`, `CryptoPayoutWallet`, `CredentialEncryptionKey`,
`AdminAlertWebhookUrl`, `UpstashRedisRestUrl`, `UpstashRedisRestToken`,
`AnalyticsSalt`:

```bash
AWS_PROFILE=sst npx sst secret list --stage production
```

`secret list` prints the values, not just the names. Run it in your own
terminal, not in an agent session - CLAUDE.md asks that secret values never
enter an agent's context, and this is the command that would do it.

Notes:
- **`NextauthUrl`** - set to the CloudFront URL for the smoke test, then update
  it to `https://dcrep.xyz` at cutover and redeploy.
- **`UpstashRedisRestUrl` / `Token`** - without these the rate limiter degrades
  to a per-process Map, which on Lambda means *no limit at all*, including on
  the routes that grant paid plans. Free tier at upstash.com is enough. Create
  the database in **Tokyo** to match the server function, pick **Regional**
  (not Global), and use the **read-write** REST token - the read-only one
  rejects the `INCR` the limiter depends on, and it fails quietly.
- **`AnalyticsSalt`** - `openssl rand -hex 32`. Salts the daily visitor hash so
  analytics can count unique visitors without storing anything identifying.
- **`CredentialEncryptionKey`** - must be the *same* value the bot uses on Fly,
  or the bot can't decrypt BYOK provider keys the web app saved.

---

## First deploy (no DNS change)

```bash
AWS_PROFILE=sst npx sst deploy --stage production
```

Outputs a CloudFront URL like `https://d111111abcdef8.cloudfront.net`. The
domain is deliberately **not** attached yet - dcrep.xyz keeps pointing at Vercel
until you've confirmed AWS works.

For Discord login to work on that temporary URL, add its callback to the Discord
app's OAuth2 redirects:
`https://<cloudfront-url>/api/auth/callback/discord`

### Smoke test - do all of these

```bash
curl -sI https://<cloudfront-url>/ | grep -i content-security-policy
```

1. **CSP nonce.** Fetch a page once and confirm the `nonce-…` in the
   `Content-Security-Policy` response header **matches** the `nonce="…"` on the
   `<script>` tags in that same response. This is verified working under
   `next start`; if OpenNext ever runs middleware as a separate function the
   nonces desync and every script is blocked - a blank white page. Check it.
2. **Health/database** - `curl https://<cloudfront-url>/api/health` → `{"status":"ok","db":true}`.
   A `degraded` here means the pooler URL or security group is wrong.
3. **Login** - sign in with Discord end to end.
4. **A dynamic page** - load `/dashboard`, which exercises SSR + session + DB.
5. **Static assets** - confirm CSS/fonts load (S3 origin + CloudFront wiring).

---

## Cutover to dcrep.xyz

Only after the smoke test passes.

### If DNS moves to Route53 (recommended - SST automates the cert)

1. Route53 → Create hosted zone for `dcrep.xyz`.
2. At your registrar, change the nameservers to the four Route53 NS records.
   Wait for propagation (`dig NS dcrep.xyz`).
3. Deploy with the domain enabled:

```bash
DCREP_DOMAIN=dcrep.xyz AWS_PROFILE=sst npx sst deploy --stage production
```

SST issues the ACM certificate, validates it via DNS, and points the apex and
`www` at CloudFront.

### If DNS stays at your current registrar

Request an ACM cert in **us-east-1** (CloudFront only reads certs from there),
add the validation CNAME at your registrar, then CNAME `dcrep.xyz` to the
CloudFront distribution. Apex CNAMEs need a registrar supporting ALIAS/flattening.

### Then, in order

1. `AWS_PROFILE=sst npx sst secret set NextauthUrl https://dcrep.xyz --stage production`
2. Redeploy so the new `NEXTAUTH_URL` / `NEXT_PUBLIC_APP_URL` take effect.
3. Discord Developer Portal → OAuth2 → set the redirect to
   `https://dcrep.xyz/api/auth/callback/discord` and remove the CloudFront one.
4. Fly bot: make sure its `DATABASE_URL` also uses the pooler, and that
   `CREDENTIAL_ENCRYPTION_KEY` matches.
5. Delete the Vercel project **only after** a day of clean traffic.

---

## Rollback

DNS still points wherever you last set it, so the fast rollback is to point it
back at Vercel - keep that project alive until you're confident.

Infrastructure rollback:

```bash
AWS_PROFILE=sst npx sst deploy --stage production
```

from the previous commit. Production `removal` is set to `retain`, so
`sst remove` will not destroy state on a mistyped command.

---

## Continuous deploys

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) replaces Vercel's
git integration: push to `main` → typecheck + test → `sst deploy`. It needs

- repo **secret** `AWS_DEPLOY_ROLE_ARN` - an IAM role trusting GitHub's OIDC
  provider (no long-lived keys in the repo), and
- repo **variable** `DCREP_DOMAIN` - set to `dcrep.xyz` after cutover, left
  unset before it.

---

## Known gaps vs Vercel

| Vercel gave you | On AWS |
|---|---|
| Preview deploy per PR | `npx sst deploy --stage pr-123` manually, or extend the workflow |
| Built-in analytics | Replaced by first-party analytics in `/admin` |
| Image optimization CDN | OpenNext ships an image optimizer Lambda; `next/image` is currently unused in pages, so this is untested here |
| Instant rollback button | Redeploy a previous commit, or repoint DNS |
| Zero-config env vars | `sst secret set`, per stage |
