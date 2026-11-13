# dcRep - agent instructions

## AWS Guidance

> Source: [aws/agent-toolkit-for-aws](https://github.com/aws/agent-toolkit-for-aws/blob/main/rules/aws-agent-rules.md),
> installed 2026-08-05 during Agent Toolkit setup. Vendor guidance, not
> project-authored - treat it as advisory and defer to explicit user
> instruction where the two conflict.

- Prefer the AWS MCP Server for AWS interactions - it provides sandboxed
  execution, observability, and audit logging. If unavailable, use the
  AWS CLI directly.
- Before starting a task, check whether a relevant AWS skill is available.
  Load the skill with `retrieve_skill` and prefer its guidance over
  general knowledge.
- When uncertain about specific AWS details (API parameters, permissions,
  limits, error codes), verify against documentation rather than guessing.
  State uncertainty explicitly if you cannot confirm.
- When creating infrastructure, prefer infrastructure-as-code (AWS CDK or
  CloudFormation) over direct CLI commands.
- When working with infrastructure, follow AWS Well-Architected Framework
  principles.
- Do not use em dashes in AWS resource names or descriptions. Use
  hyphens instead.

### Secret Safety

- MUST load the `aws-secrets-manager` skill first for any secret,
  credential, API key, token, or password task. MUST NOT call
  `secretsmanager get-secret-value` or `batch-get-secret-value`, and MUST
  NOT hit the Secrets Manager Agent daemon directly. MUST use
  `{{resolve:secretsmanager:secret-id:SecretString:json-key}}` with
  `asm-exec` so the secret resolves at runtime without entering context.

## Project-specific notes

- **Hosting.** Both tiers run on Fly.io in `nrt`: the web app from
  `Dockerfile.web` + `fly.web.toml` (runbook in
  [docs/deployment/FLY_WEB.md](./docs/deployment/FLY_WEB.md)), the Discord bot
  from `Dockerfile` + `fly.toml`. The AWS path ([sst.config.ts](./sst.config.ts),
  [docs/deployment/AWS_DEPLOYMENT.md](./docs/deployment/AWS_DEPLOYMENT.md)) is
  kept as an undeployed alternative; the AWS account was never activated. The
  `deploy.yml` workflow still targets AWS and will fail on a push to `main`
  until it is disabled or repointed.
- **Regions.** Supabase runs in **`ap-northeast-1`** (Tokyo) - confirm from the
  `DATABASE_URL` host, which carries the region, rather than from memory. Both
  compute tiers sit next to it: the Lambda (`sst.config.ts`) and the Discord bot
  (`fly.toml`, region `nrt`). This file previously claimed Supabase was in
  Mumbai; it is not, and both tiers were deployed thousands of kilometres away
  on the strength of that claim. The bot pays ~10 database round trips per
  scored message, so the distance is a throughput ceiling, not a nicety.
  CloudFront ACM certificates must still be issued in `us-east-1` regardless.
  The AWS Agent Toolkit service is only available in `us-east-1`.
- **Database connections.** `packages/db/src/client.ts` sizes its pool by
  runtime: Lambda gets `max: 1` because concurrency multiplies pools rather than
  sharing them. `DATABASE_URL` must point at Supabase's transaction pooler
  (port 6543), not the direct database.
- **Secrets** are set per stage with `npx sst secret set <Name> <value>`, stored
  in SSM Parameter Store. Never commit them; never read their values into
  context.
