# Deploying dcRep web to Fly.io

The web app runs as one always-on Node process (`next start`) in Tokyo (`nrt`),
next to Supabase and the bot. Config: [`fly.web.toml`](../../fly.web.toml).
Image: [`Dockerfile.web`](../../Dockerfile.web).

Deployed 2026-11-13 as `dcrep-web` at <https://dcrep-web.fly.dev>, one
`shared-cpu-1x` / 1 GB machine. Smoke test that day: `/api/health` ok with the
database, pages 200, CSP nonce matches, and the waitlist limit returned 429 on
the sixth request even with a different forged `X-Forwarded-For` each time.
Discord sign-in and the DNS cutover were not yet done.

DNS records Fly expects (apex and `www`): `A 66.241.124.23`,
`AAAA 2a09:8280:1::201:df40:0`.

## One-time setup

```bash
fly apps create dcrep-web
```

Set the secrets in your own terminal, not in an agent session. Names match
`.env`; copy each value from there.

```bash
fly secrets set -a dcrep-web --stage \
  DATABASE_URL='...' NEXTAUTH_SECRET='...' NEXTAUTH_URL='https://dcrep-web.fly.dev' \
  DISCORD_CLIENT_ID='...' DISCORD_CLIENT_SECRET='...' \
  PLATFORM_ADMIN_DISCORD_IDS='...' CRYPTO_PAYOUT_WALLET='...' \
  ADMIN_ALERT_WEBHOOK_URL='...' WAITLIST_MODE='...' WAITLIST_WEBHOOK_URL='...'
```

Notes:
- **`DATABASE_URL`**: use the Supabase pooler string (port 6543).
- **`NEXTAUTH_URL`**: the `fly.dev` URL for the smoke test, `https://dcrep.xyz` after cutover.
- **`ANALYTICS_SALT`**: `openssl rand -hex 32`. Not in `.env` today.
- **`CREDENTIAL_ENCRYPTION_KEY`**: must equal the bot's value, or the bot cannot
  decrypt provider keys saved from the web app. Not in `.env` today.
- **Upstash** (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`): optional
  while exactly one machine runs, required before scaling to two.
- **Stripe / LiveKit** keys: only if billing or the voice dock is switched on.
  `NEXT_PUBLIC_LIVEKIT_URL` is compiled into the bundle, so it goes in
  `fly.web.toml` `[build.args]`, not in secrets.

## Deploy

```bash
fly deploy -c fly.web.toml
```

## Smoke test (before touching DNS)

1. `curl https://dcrep-web.fly.dev/api/health` returns `{"status":"ok","db":true}`.
2. Add `https://dcrep-web.fly.dev/api/auth/callback/discord` to the Discord
   app's OAuth2 redirects, then sign in end to end.
3. Load `/dashboard` (session + database) and `/docs/scoring` (static).
4. Fetch `/` and confirm the `nonce-...` in the `Content-Security-Policy`
   header matches the `nonce` on the page's script tags.

## Cutover to dcrep.xyz

```bash
fly certs add dcrep.xyz -a dcrep-web
```

```bash
fly certs add www.dcrep.xyz -a dcrep-web
```

`fly certs show dcrep.xyz -a dcrep-web` prints the A and AAAA records. Set them
at GoDaddy in place of the Vercel records. Then:

1. `fly secrets set -a dcrep-web NEXTAUTH_URL=https://dcrep.xyz`
2. Discord Developer Portal: set the OAuth2 redirect to
   `https://dcrep.xyz/api/auth/callback/discord`.

## Rollback

`fly releases -a dcrep-web`, then `fly deploy -c fly.web.toml --image <previous image>`.
DNS rollback is the old Vercel records, which only helps once that project is
no longer paused.
