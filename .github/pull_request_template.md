## What & why

<!-- What changes, and what problem it solves. Link the issue if there is one. -->

## How it was verified

<!-- Not "it builds". What did you actually run or observe? -->

- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] Exercised the affected flow manually (say which)

## Risk

<!-- Delete the lines that don't apply. -->

- [ ] **Touches scoring** — scores change for existing members; note the expected direction
- [ ] **Touches billing/payments** — money path; describe the failure mode if this is wrong
- [ ] **Touches auth/permissions** — say which roles gain or lose access
- [ ] **Includes a migration** — is it reversible? does it delete or rewrite rows?
- [ ] **Needs a new env var** — added to `.env.example` and to the deploy target

## Rollback

<!-- How do we undo this if it goes wrong in production? -->
