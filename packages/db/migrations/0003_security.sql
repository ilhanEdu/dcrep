-- Custom SQL migration file, put your code below! --

-- Security hardening (C14 + C15).
--
-- C14 — Row Level Security: enable RLS on every public table. The application
-- connects as the table owner (Supabase `postgres` role), which BYPASSES RLS,
-- so the app is unaffected. With RLS enabled and no anon/authenticated policies,
-- the Supabase auto-generated PostgREST API is denied by default — closing the
-- accidental "RLS disabled = world-readable" exposure.
--
-- C15 — Append-only immutability: block UPDATE on the audit log and the score
-- ledger via triggers so recorded history can't be altered. DELETE is left to
-- cascade from member/server purges (the retention path, §7.4); the app itself
-- never updates or deletes these tables.

-- ── C14: enable RLS everywhere ──────────────────────────────────
ALTER TABLE "servers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "server_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contributions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bookmarks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "endorsements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "score_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "score_history" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "penalties" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "appeals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "anti_gaming_flags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "badges" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "archetypes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "channel_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tier_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recompute_queue" ENABLE ROW LEVEL SECURITY;

-- ── C15: append-only immutability ───────────────────────────────
CREATE OR REPLACE FUNCTION dcrep_block_update() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'append-only table "%": UPDATE is not permitted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_no_update ON "audit_logs";
CREATE TRIGGER audit_logs_no_update
  BEFORE UPDATE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION dcrep_block_update();

DROP TRIGGER IF EXISTS score_events_no_update ON "score_events";
CREATE TRIGGER score_events_no_update
  BEFORE UPDATE ON "score_events"
  FOR EACH ROW EXECUTE FUNCTION dcrep_block_update();
