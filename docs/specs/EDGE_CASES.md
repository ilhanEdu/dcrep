# Edge-case coverage (spec §16)

Every scenario from the source-of-truth §16, mapped to where it's handled.

| # | Scenario | Handling | Where |
|---|---|---|---|
| 1 | Member opts out mid-period | Visibility off; excluded from leaderboards/profile (scoring paused while opted out, resumes on opt-in) | `serverMembers.optedOut`; profile/leaderboard queries filter it |
| 2 | Member leaves & rejoins | Row preserved on remove; restored on rejoin | `guildMember.ts` (remove marks lastActive), `resolveServerMember` |
| 3 | Banned member's endorsements | Voided retroactively + recompute targets | `events/guildBan.ts` → `voidEndorsementsByEndorser` |
| 4 | Admin resets score history | 24h-delayed reset; export reminder shown first | `admin/actions.ts` schedule → `cleanup-worker` executes |
| 5 | Admin leaves server | Access via live Discord perms revokes automatically; flags re-synced | `session.ts`, `guildMember.ts` |
| 6 | Message deleted after scoring | Contributions voided, score adjusted | `events/messageDelete.ts` |
| 7 | Message edited after 5-min window | Text updated, quality unchanged | `events/messageUpdate.ts` |
| 8 | Bot messages | Ignored | `messageCreate.ts` (`author.bot`) |
| 9 | Webhook messages | Ignored | `messageCreate.ts` (`webhookId`) |
| 10 | Non-English server | Char-count thresholds; configurable pattern lists | `scoring/quality.ts`, constants |
| 11 | Partial setup abandoned | Scoring paused until `setupComplete`; banner prompts admin | `messageCreate.ts` gate, `SetupBanner.tsx` |
| 12 | Tier-0 server (all new) | New accounts down-weighted (sybil 0.2); founders seedable in setup | `anti-gaming/sybil`, setup wizard |
| 13 | Vacation mode | Decay paused; scoring continues | `decay-worker.ts`, `serverMembers.vacationMode` |
| 14 | Code bursts in dev channel | `burst_allowed` channel type exempts spam-burst | `anti-gaming/spam-burst.ts` |
| 15 | Thread deleted after impact | Starter contribution + impact voided | `events/threadDelete.ts` |
| 16 | Mod endorses same target 3+/7d | Flag raised + audit logged | `anti-gaming-service.checkModEndorseAbuse` |
| 17 | Admin inflates own score | Self-endorse blocked; audit log immutable | `mod.ts`, audit trigger (C15) |
| 18 | New server bootstrapping | Founder seed + sybil ramp for new accounts | setup wizard, sybil weighting |
| 19 | Tier-6 then inactive | Decays but tier-floor protected past 90d | `scoring/decay.ts` (tier floor) |
| 20 | Multiple installs | One per server (unique guild id) | `servers.discordGuildId` UNIQUE |
| 21 | Discord API outage | Durable recompute queue; replay backlog on reconnect | `recompute_queue`, `replayRecomputeBacklog` |
| 22 | Full data deletion request | Purged within 30 days; removed from leaderboards | settings action + `cleanup-worker` |
| 23 | Plan downgrade | Data preserved, features locked | `lib/plan.ts` gating (no data deletion) |
| 24 | Mutual mod↔member endorsement | Both flagged; reciprocal endorsements voided (weight 0) | `anti-gaming/endorsement-rings.detectReciprocal` |
| 25 | Server with 2–3 members | "Not enough data" until 10+ tracked | public leaderboard `trackedMemberCount` gate |

Pure scoring/anti-gaming logic (cases 10, 12, 14, 16, 19, 24) is covered by the
unit suites in `packages/scoring` and `packages/anti-gaming`; the rest are
Discord-event / request-flow integrations wired in the handlers above.
