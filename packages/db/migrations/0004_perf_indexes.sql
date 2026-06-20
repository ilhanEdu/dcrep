-- Custom SQL migration file, put your code below! --

-- Performance: hot-path indexes (D22 / §7.5).
-- CONCURRENTLY is avoided so this runs inside the migration transaction; these
-- tables are small at launch. Revisit with CONCURRENTLY for large live tables.

-- Leaderboards + rank: order/scan by score within a server (opt-out filtered).
CREATE INDEX IF NOT EXISTS "sm_by_server_score"
  ON "server_members" ("server_id", "score" DESC);

-- Decay + "past pillars" scans by inactivity within a server.
CREATE INDEX IF NOT EXISTS "sm_by_server_lastactive"
  ON "server_members" ("server_id", "last_active");

-- Recompute 30-day window + dashboard feed: a member's recent contributions.
CREATE INDEX IF NOT EXISTS "contrib_by_member_scoredat"
  ON "contributions" ("server_member_id", "scored_at");

-- Channel-flooding + spam-burst counts: a member's messages in one channel.
CREATE INDEX IF NOT EXISTS "contrib_by_member_channel"
  ON "contributions" ("server_member_id", "channel_discord_id");

-- Admin recent-events feed: a member's score events newest-first.
CREATE INDEX IF NOT EXISTS "score_event_by_member_created"
  ON "score_events" ("server_member_id", "created_at");
