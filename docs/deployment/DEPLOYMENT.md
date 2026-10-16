# Deploying dcRep

Two deployables: the **web app** (Next.js → AWS, see
[AWS_DEPLOYMENT.md](./AWS_DEPLOYMENT.md)) and the **bot** (always-on
worker → Fly.io / Railway / any container host). Both read the same Postgres
(Supabase) and the same env vars (see `.env.example`).

## 0. Prerequisites
- Supabase project (Postgres) - copy the connection string into `DATABASE_URL`.
- Discord application (bot token, client id/secret) at <https://discord.com/developers>.
- (Optional) Stripe account - only needed if you set `BILLING_ENABLED=true`.

Apply migrations once against your database:

```bash
npm run db:migrate
```

Register slash commands once (and after changing them):

```bash
npm -w @dcrep/bot run register          # global (~1h propagation)
DISCORD_DEV_GUILD_ID=... npm -w @dcrep/bot run register   # instant, one test guild
```

## 1. Web app → AWS

See **[AWS_DEPLOYMENT.md](./AWS_DEPLOYMENT.md)** - CloudFront + S3 + a Lambda
server function, provisioned by SST from `sst.config.ts`. Secrets go in SSM via
`npx sst secret set`, not in a dashboard.

The repo's `vercel.json` is left in place only as a rollback path while DNS is
still being cut over; it is not the deployment target.

## 2. Bot → Fly.io (or Railway)
The bot runs under `tsx` (workspace packages ship TS source). The included
`Dockerfile` builds the workspace and runs `@dcrep/bot`.

**Fly:**
```bash
fly launch --no-deploy          # uses fly.toml
fly secrets set DATABASE_URL=... DISCORD_BOT_TOKEN=... DISCORD_CLIENT_ID=...
fly deploy
```

**Railway:** New Service → Deploy from repo → it detects the `Dockerfile`. Add the
same env vars. No exposed ports needed (the bot is an outbound Gateway client).

## 3. Stripe webhook (only if `BILLING_ENABLED=true`)
- Add an endpoint `https://<your-domain>/api/webhooks/stripe` listening for
  `checkout.session.completed` and `customer.subscription.*`.
- Put the signing secret in `STRIPE_WEBHOOK_SECRET`.

## Keeping it free
Leave `BILLING_ENABLED` unset/false. All features are unlocked and no member
caps apply, regardless of a server's plan. The score recompute queue is durable
in Postgres (`recompute_queue` table) - no Redis service required.
