-- Custom SQL migration file, put your code below! --

-- First-party web analytics (see packages/db/src/schema/analytics.ts).
--
-- Stores no cookies, no raw IPs, and no full referring URLs. `visitor_hash` is
-- a salted daily-rotating digest, so it counts uniques within a day without
-- being a persistent identifier.

CREATE TABLE IF NOT EXISTS "web_events" (
  "id"            uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kind"          varchar(32)  NOT NULL,
  "visitor_hash"  varchar(64)  NOT NULL,
  "session_key"   varchar(64)  NOT NULL,
  "path"          varchar(512) NOT NULL,
  "referrer_host" varchar(255),
  "utm_source"    varchar(128),
  "utm_medium"    varchar(128),
  "utm_campaign"  varchar(128),
  "country"       varchar(2),
  "device"        varchar(16)  NOT NULL,
  "created_at"    timestamp with time zone DEFAULT now() NOT NULL
);

-- Every dashboard query windows by time; the others serve the per-kind,
-- per-session (bounce rate) and per-visitor (uniques) rollups.
CREATE INDEX IF NOT EXISTS "web_events_by_created"  ON "web_events" ("created_at");
CREATE INDEX IF NOT EXISTS "web_events_by_kind"     ON "web_events" ("kind", "created_at");
CREATE INDEX IF NOT EXISTS "web_events_by_session"  ON "web_events" ("session_key");
CREATE INDEX IF NOT EXISTS "web_events_by_visitor"  ON "web_events" ("visitor_hash", "created_at");
