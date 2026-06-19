CREATE TYPE "public"."appeal_status" AS ENUM('open', 'resolved_upheld', 'resolved_reversed');--> statement-breakpoint
CREATE TYPE "public"."archetype" AS ENUM('helper', 'researcher', 'builder', 'curator', 'mentor', 'connector', 'anchor');--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('config_change', 'manual_penalty', 'penalty_reversed', 'flag_confirmed', 'flag_dismissed', 'mod_endorse', 'score_reset', 'member_removed', 'plan_changed', 'role_mapping_changed');--> statement-breakpoint
CREATE TYPE "public"."badge" AS ENUM('first_blood', 'problem_solver', 'community_pillar', 'streak_master', 'highly_endorsed', 'thread_starter', 'knowledge_base', 'comeback');--> statement-breakpoint
CREATE TYPE "public"."channel_type" AS ENUM('general', 'help', 'showcase', 'discussion', 'resources', 'announcements', 'burst_allowed', 'excluded');--> statement-breakpoint
CREATE TYPE "public"."contribution_type" AS ENUM('message', 'thread_reply', 'help_answer', 'guide', 'code_share', 'resource');--> statement-breakpoint
CREATE TYPE "public"."endorsement_type" AS ENUM('peer', 'mod_high_value');--> statement-breakpoint
CREATE TYPE "public"."flag_status" AS ENUM('pending', 'confirmed', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."flag_type" AS ENUM('reaction_trading', 'endorsement_ring', 'sybil', 'spam_burst', 'content_duplication', 'channel_flooding', 'mod_abuse', 'fake_helpful');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('endorsement', 'penalty', 'tier_change', 'appeal_update', 'badge_earned', 'flag_review');--> statement-breakpoint
CREATE TYPE "public"."penalty_type" AS ENUM('spam_burst', 'duplicate', 'reaction_trading', 'endorsement_ring', 'sybil', 'channel_flooding', 'mod_manual');--> statement-breakpoint
CREATE TYPE "public"."plan" AS ENUM('free', 'community', 'pro', 'enterprise');--> statement-breakpoint
CREATE TYPE "public"."score_component" AS ENUM('Q', 'V', 'I', 'C', 'penalty', 'decay');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('active', 'trialing', 'past_due', 'canceled', 'incomplete');--> statement-breakpoint
CREATE TYPE "public"."tier" AS ENUM('observer', 'contributor', 'regular', 'trusted', 'veteran', 'expert', 'legend');--> statement-breakpoint
CREATE TABLE "servers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"discord_guild_id" varchar(20) NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"owner_discord_id" varchar(20) NOT NULL,
	"plan" "plan" DEFAULT 'free' NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"setup_complete" boolean DEFAULT false NOT NULL,
	"leaderboard_public" boolean DEFAULT true NOT NULL,
	"announcement_channel_id" varchar(20),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "servers_discord_guild_id_unique" UNIQUE("discord_guild_id")
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"discord_user_id" varchar(20) NOT NULL,
	"username" text NOT NULL,
	"avatar" text,
	"global_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"account_created_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_discord_user_id_unique" UNIQUE("discord_user_id")
);
--> statement-breakpoint
CREATE TABLE "server_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"tier" "tier" DEFAULT 'observer' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"highest_tier" "tier" DEFAULT 'observer' NOT NULL,
	"vacation_mode" boolean DEFAULT false NOT NULL,
	"opted_out" boolean DEFAULT false NOT NULL,
	"is_mod" boolean DEFAULT false NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"tracking_start" timestamp with time zone DEFAULT now() NOT NULL,
	"last_active" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookmarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contribution_id" uuid NOT NULL,
	"by_server_member_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"channel_discord_id" varchar(20) NOT NULL,
	"channel_type" "channel_type" DEFAULT 'general' NOT NULL,
	"message_discord_id" varchar(20) NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"features" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"quality_score" real DEFAULT 0 NOT NULL,
	"type" "contribution_type" DEFAULT 'message' NOT NULL,
	"voided" boolean DEFAULT false NOT NULL,
	"scored_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contribution_id" uuid NOT NULL,
	"reactor_server_member_id" uuid NOT NULL,
	"emoji" varchar(64) NOT NULL,
	"reactor_tier" "tier" DEFAULT 'observer' NOT NULL,
	"weight" real DEFAULT 0 NOT NULL,
	"is_trading_flagged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "endorsements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"endorser_server_member_id" uuid NOT NULL,
	"target_server_member_id" uuid NOT NULL,
	"contribution_id" uuid,
	"reason" text,
	"weight" real DEFAULT 0 NOT NULL,
	"type" "endorsement_type" DEFAULT 'peer' NOT NULL,
	"voided" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "score_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"component" "score_component" NOT NULL,
	"delta" real NOT NULL,
	"reason" text,
	"source_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "score_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"date" date NOT NULL,
	"q_score" real DEFAULT 0 NOT NULL,
	"v_score" real DEFAULT 0 NOT NULL,
	"i_score" real DEFAULT 0 NOT NULL,
	"c_score" real DEFAULT 0 NOT NULL,
	"penalties" real DEFAULT 0 NOT NULL,
	"total_score" integer DEFAULT 0 NOT NULL,
	"tier" "tier" DEFAULT 'observer' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appeals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"penalty_id" uuid NOT NULL,
	"server_member_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" "appeal_status" DEFAULT 'open' NOT NULL,
	"resolved_by" uuid,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "penalties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"type" "penalty_type" NOT NULL,
	"amount" integer NOT NULL,
	"reason" text NOT NULL,
	"applied_by" uuid,
	"is_automatic" boolean DEFAULT true NOT NULL,
	"is_reversible" boolean DEFAULT true NOT NULL,
	"reversed" boolean DEFAULT false NOT NULL,
	"appeal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "anti_gaming_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"flag_type" "flag_type" NOT NULL,
	"involved_member_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "flag_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "archetypes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"primary_archetype" "archetype" NOT NULL,
	"secondary_archetypes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "archetypes_server_member_id_unique" UNIQUE("server_member_id")
);
--> statement-breakpoint
CREATE TABLE "badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"badge_type" "badge" NOT NULL,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "channel_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"channel_discord_id" varchar(20) NOT NULL,
	"channel_type" "channel_type" DEFAULT 'general' NOT NULL,
	"custom_weight" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tier_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"tier_number" integer NOT NULL,
	"min_score" integer NOT NULL,
	"discord_role_id" varchar(20),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"actor_server_member_id" uuid,
	"action" "audit_action" NOT NULL,
	"target_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"stripe_customer_id" text,
	"stripe_subscription_id" text,
	"plan" "plan" DEFAULT 'free' NOT NULL,
	"status" "subscription_status" DEFAULT 'active' NOT NULL,
	"current_period_end" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_server_id_unique" UNIQUE("server_id")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"type" "notification_type" NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"read" boolean DEFAULT false NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "server_members" ADD CONSTRAINT "server_members_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_members" ADD CONSTRAINT "server_members_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmarks" ADD CONSTRAINT "bookmarks_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmarks" ADD CONSTRAINT "bookmarks_by_server_member_id_server_members_id_fk" FOREIGN KEY ("by_server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_reactor_server_member_id_server_members_id_fk" FOREIGN KEY ("reactor_server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_endorser_server_member_id_server_members_id_fk" FOREIGN KEY ("endorser_server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_target_server_member_id_server_members_id_fk" FOREIGN KEY ("target_server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_history" ADD CONSTRAINT "score_history_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_penalty_id_penalties_id_fk" FOREIGN KEY ("penalty_id") REFERENCES "public"."penalties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_resolved_by_server_members_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."server_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_applied_by_server_members_id_fk" FOREIGN KEY ("applied_by") REFERENCES "public"."server_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anti_gaming_flags" ADD CONSTRAINT "anti_gaming_flags_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anti_gaming_flags" ADD CONSTRAINT "anti_gaming_flags_reviewed_by_server_members_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."server_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "archetypes" ADD CONSTRAINT "archetypes_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "badges" ADD CONSTRAINT "badges_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_configs" ADD CONSTRAINT "channel_configs_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tier_configs" ADD CONSTRAINT "tier_configs_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_server_member_id_server_members_id_fk" FOREIGN KEY ("actor_server_member_id") REFERENCES "public"."server_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_server_member" ON "server_members" USING btree ("server_id","member_id");--> statement-breakpoint
CREATE INDEX "bookmark_by_contribution" ON "bookmarks" USING btree ("contribution_id");--> statement-breakpoint
CREATE INDEX "contrib_by_member" ON "contributions" USING btree ("server_member_id");--> statement-breakpoint
CREATE INDEX "contrib_by_message" ON "contributions" USING btree ("message_discord_id");--> statement-breakpoint
CREATE INDEX "contrib_by_hash" ON "contributions" USING btree ("content_hash");--> statement-breakpoint
CREATE INDEX "reaction_by_contribution" ON "reactions" USING btree ("contribution_id");--> statement-breakpoint
CREATE INDEX "reaction_by_reactor" ON "reactions" USING btree ("reactor_server_member_id");--> statement-breakpoint
CREATE INDEX "endorse_by_target" ON "endorsements" USING btree ("target_server_member_id");--> statement-breakpoint
CREATE INDEX "endorse_by_endorser" ON "endorsements" USING btree ("endorser_server_member_id");--> statement-breakpoint
CREATE INDEX "score_event_by_member" ON "score_events" USING btree ("server_member_id");--> statement-breakpoint
CREATE INDEX "score_history_by_member_date" ON "score_history" USING btree ("server_member_id","date");--> statement-breakpoint
CREATE INDEX "appeal_by_member" ON "appeals" USING btree ("server_member_id");--> statement-breakpoint
CREATE INDEX "penalty_by_member" ON "penalties" USING btree ("server_member_id");--> statement-breakpoint
CREATE INDEX "flag_by_server_status" ON "anti_gaming_flags" USING btree ("server_id","status");--> statement-breakpoint
CREATE INDEX "archetype_by_member" ON "archetypes" USING btree ("server_member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_member_badge" ON "badges" USING btree ("server_member_id","badge_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_server_channel" ON "channel_configs" USING btree ("server_id","channel_discord_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_server_tier" ON "tier_configs" USING btree ("server_id","tier_number");--> statement-breakpoint
CREATE INDEX "audit_by_server" ON "audit_logs" USING btree ("server_id");--> statement-breakpoint
CREATE INDEX "notif_by_member_read" ON "notifications" USING btree ("server_member_id","read");