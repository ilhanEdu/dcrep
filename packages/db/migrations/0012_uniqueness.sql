-- Custom SQL migration file, put your code below! --

-- Uniqueness constraints for rows that are conceptually one-per-key but were
-- only ever enforced in application code.
--
-- Each block de-duplicates first, then adds the constraint, so this is safe to
-- run against a live database that already contains duplicates. Duplicates are
-- expected here: the writers below all did read-then-write or fire-and-forget
-- inserts with no constraint to catch a concurrent second copy.

-- ── score_history: one snapshot per member per day ──────────────
-- upsertDailyHistory did SELECT-then-INSERT, so two concurrent recomputes on
-- the same day could both miss and both insert. Duplicate rows then corrupt the
-- "previous snapshot" delta that drives the admin activity feed.
DELETE FROM "score_history" a
USING "score_history" b
WHERE a."server_member_id" = b."server_member_id"
  AND a."date" = b."date"
  AND a."id" < b."id";                  -- keep the most recently inserted row

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_score_history_member_date"
  ON "score_history" ("server_member_id", "date");

-- ── contributions: one row per Discord message ──────────────────
-- Discord can redeliver messageCreate (gateway resume, at-least-once delivery),
-- and the handler had no guard, so a redelivered message scored twice.
DELETE FROM "contributions" a
USING "contributions" b
WHERE a."message_discord_id" = b."message_discord_id"
  AND a."id" > b."id";                  -- keep the first one scored

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_contribution_message"
  ON "contributions" ("message_discord_id");

-- ── reactions: one reaction per (contribution, reactor, emoji) ───
DELETE FROM "reactions" a
USING "reactions" b
WHERE a."contribution_id" = b."contribution_id"
  AND a."reactor_server_member_id" = b."reactor_server_member_id"
  AND a."emoji" = b."emoji"
  AND a."id" > b."id";

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_reaction_contribution_reactor_emoji"
  ON "reactions" ("contribution_id", "reactor_server_member_id", "emoji");

-- ── crypto_invoices: no two *live* invoices share an exact amount ─
-- Exact-amount matching is what binds an on-chain transfer to exactly one
-- invoice, so a collision between two payable invoices would make a single
-- payment ambiguous. Invoice creation retried on collision but gave up after 40
-- attempts and proceeded anyway; this makes the collision impossible instead.
-- Partial: settled/expired invoices are free to reuse an amount.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_pending_invoice_amount"
  ON "crypto_invoices" ("chain", "token", "expected_token_amount")
  WHERE "status" = 'pending';
