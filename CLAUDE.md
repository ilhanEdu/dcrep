# dcRep — agent instructions

## AWS Guidance

> Source: [aws/agent-toolkit-for-aws](https://github.com/aws/agent-toolkit-for-aws/blob/main/rules/aws-agent-rules.md),
> installed 2026-08-05 during Agent Toolkit setup. Vendor guidance, not
> project-authored — treat it as advisory and defer to explicit user
> instruction where the two conflict.

- Prefer the AWS MCP Server for AWS interactions — it provides sandboxed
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

- **Hosting.** Web app deploys to AWS via SST ([sst.config.ts](./sst.config.ts),
  runbook in [docs/deployment/AWS_DEPLOYMENT.md](./docs/deployment/AWS_DEPLOYMENT.md)). SST is Pulumi-based
  infrastructure-as-code, which satisfies the IaC rule above; do not replace it
  with ad-hoc CLI provisioning. The Discord bot stays on Fly.io — it is an
  always-on Gateway websocket client and does not belong on Lambda.
- **Regions.** Lambda runs in `ap-south-1` to sit next to Supabase. CloudFront
  ACM certificates must be issued in `us-east-1` regardless. The AWS Agent
  Toolkit service is only available in `us-east-1`.
- **Database connections.** `packages/db/src/client.ts` sizes its pool by
  runtime: Lambda gets `max: 1` because concurrency multiplies pools rather than
  sharing them. `DATABASE_URL` must point at Supabase's transaction pooler
  (port 6543), not the direct database.
- **Secrets** are set per stage with `npx sst secret set <Name> <value>`, stored
  in SSM Parameter Store. Never commit them; never read their values into
  context.
