CREATE TYPE "public"."brain_example_source" AS ENUM('manual', 'endorse', 'flag');--> statement-breakpoint
CREATE TYPE "public"."brain_verdict" AS ENUM('great', 'ok', 'junk');--> statement-breakpoint
CREATE TABLE "ai_scores" (
	"server_id" uuid NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"brain_version" integer DEFAULT 1 NOT NULL,
	"score" real NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"model" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_scores_server_id_content_hash_brain_version_pk" PRIMARY KEY("server_id","content_hash","brain_version")
);
--> statement-breakpoint
CREATE TABLE "brain_examples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"content_excerpt" text NOT NULL,
	"verdict" "brain_verdict" NOT NULL,
	"admin_note" text,
	"source" "brain_example_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member_insights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_member_id" uuid NOT NULL,
	"requested_by" uuid,
	"report" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "server_brains" (
	"server_id" uuid PRIMARY KEY NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"values" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"never_rewarded" text DEFAULT '' NOT NULL,
	"knowledge" text DEFAULT '' NOT NULL,
	"adopted_from" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_scores" ADD CONSTRAINT "ai_scores_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brain_examples" ADD CONSTRAINT "brain_examples_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_insights" ADD CONSTRAINT "member_insights_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_brains" ADD CONSTRAINT "server_brains_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_score_by_server_created" ON "ai_scores" USING btree ("server_id","created_at");--> statement-breakpoint
CREATE INDEX "brain_example_by_server" ON "brain_examples" USING btree ("server_id","created_at");--> statement-breakpoint
CREATE INDEX "member_insight_by_member" ON "member_insights" USING btree ("server_member_id","created_at");