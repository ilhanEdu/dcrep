/// <reference path="./.sst/platform/config.d.ts" />

/**
 * AWS deployment for the dcRep web app (replaces Vercel).
 *
 * Architecture mirrors what Vercel does under the hood: CloudFront in front of
 * an S3 origin for static assets, and a Lambda server function for SSR, the
 * App Router, and the API routes. That keeps the app inside AWS's perpetual
 * free tiers (CloudFront egress, Lambda requests) rather than a 12-month trial.
 *
 * The Discord bot is NOT deployed here — it stays on Fly.io. It's an always-on
 * Gateway client with an outbound websocket, which is the one workload shape
 * Lambda is actively bad at.
 *
 * First deploy:  npx sst deploy --stage production
 * Runbook:       docs/deployment/AWS_DEPLOYMENT.md
 */

export default $config({
  app(input) {
    return {
      name: 'dcrep',
      // Production state is retained on `sst remove` so a mistyped command
      // can't take the site's infrastructure with it.
      removal: input?.stage === 'production' ? 'retain' : 'remove',
      home: 'aws',
      providers: {
        // Co-located with Supabase, which is in ap-northeast-1 (Tokyo).
        //
        // This previously said ap-south-1 "to sit next to Supabase (Mumbai)".
        // Supabase is not in Mumbai — the project runs in ap-northeast-1 — so
        // the function was ~6,700km from its database on the strength of a
        // comment that was simply wrong. Every SSR render issues database
        // queries, so a region mismatch here is added latency on essentially
        // every uncached request. Verify against the DATABASE_URL host before
        // changing this again: the hostname carries the region.
        //
        // CloudFront still requires its ACM certificate in us-east-1. SST
        // provisions that cert in us-east-1 on its own when `domain` is set,
        // so this stays a single-region config from here.
        aws: { region: 'ap-northeast-1' },
      },
    };
  },

  async run() {
    // Secrets live in SSM Parameter Store, set once per stage via
    // `npx sst secret set <Name> <value> --stage production`.
    // They are never committed and never appear in the CloudFormation diff.
    const databaseUrl = new sst.Secret('DatabaseUrl');
    const nextauthSecret = new sst.Secret('NextauthSecret');
    const nextauthUrl = new sst.Secret('NextauthUrl');
    const discordClientId = new sst.Secret('DiscordClientId');
    const discordClientSecret = new sst.Secret('DiscordClientSecret');
    const platformAdminIds = new sst.Secret('PlatformAdminDiscordIds');
    const cryptoPayoutWallet = new sst.Secret('CryptoPayoutWallet');
    const credentialEncryptionKey = new sst.Secret('CredentialEncryptionKey');
    const adminAlertWebhookUrl = new sst.Secret('AdminAlertWebhookUrl');
    const upstashRedisRestUrl = new sst.Secret('UpstashRedisRestUrl');
    const upstashRedisRestToken = new sst.Secret('UpstashRedisRestToken');
    const analyticsSalt = new sst.Secret('AnalyticsSalt');

    // Attaching the custom domain is a separate, deliberate step: deploy once,
    // smoke-test the CloudFront URL, and only then flip DNS. Set
    // DCREP_DOMAIN=dcrep.xyz in the deploying shell to enable it.
    //
    // `dns: sst.aws.dns()` requires the zone to be hosted in Route53. If the
    // registrar still holds DNS, see docs/deployment/AWS_DEPLOYMENT.md — you either delegate
    // the zone to Route53 or issue the cert manually and add the CNAME.
    const domainName = process.env.DCREP_DOMAIN;
    const domain = domainName
      ? {
          name: domainName,
          redirects: [`www.${domainName}`],
          dns: sst.aws.dns(),
        }
      : undefined;

    const web = new sst.aws.Nextjs('Web', {
      path: 'apps/web',
      domain,
      environment: {
        DATABASE_URL: databaseUrl.value,
        NEXTAUTH_SECRET: nextauthSecret.value,
        NEXTAUTH_URL: nextauthUrl.value,
        DISCORD_CLIENT_ID: discordClientId.value,
        DISCORD_CLIENT_SECRET: discordClientSecret.value,
        PLATFORM_ADMIN_DISCORD_IDS: platformAdminIds.value,
        CRYPTO_PAYOUT_WALLET: cryptoPayoutWallet.value,
        CREDENTIAL_ENCRYPTION_KEY: credentialEncryptionKey.value,
        ADMIN_ALERT_WEBHOOK_URL: adminAlertWebhookUrl.value,
        // Without these the rate limiter falls back to a per-process Map, which
        // on Lambda means effectively no limit at all — including on the routes
        // that grant paid plans.
        UPSTASH_REDIS_REST_URL: upstashRedisRestUrl.value,
        UPSTASH_REDIS_REST_TOKEN: upstashRedisRestToken.value,
        ANALYTICS_SALT: analyticsSalt.value,
        NEXT_PUBLIC_APP_URL: nextauthUrl.value,
      },
      server: {
        // Next's cold start with the App Router is memory-bound more than
        // CPU-bound; 1536MB measurably beats 1024MB on TTFB for roughly the
        // same GB-second cost, because it finishes proportionally sooner.
        memory: '1536 MB',
        timeout: '30 seconds',
      },
    });

    return {
      url: web.url,
    };
  },
});
