ALTER TABLE "ai_scores" DROP CONSTRAINT "ai_scores_server_id_content_hash_brain_version_pk";--> statement-breakpoint
ALTER TABLE "ai_scores" ALTER COLUMN "model" SET DATA TYPE varchar(128);--> statement-breakpoint
ALTER TABLE "ai_scores" ADD CONSTRAINT "ai_scores_server_id_content_hash_brain_version_model_pk" PRIMARY KEY("server_id","content_hash","brain_version","model");--> statement-breakpoint
ALTER TABLE "server_brains" ADD COLUMN "ai_provider" varchar(32) DEFAULT 'platform' NOT NULL;--> statement-breakpoint
ALTER TABLE "server_brains" ADD COLUMN "ai_model" varchar(128);--> statement-breakpoint
ALTER TABLE "server_brains" ADD COLUMN "ai_base_url" text;--> statement-breakpoint
ALTER TABLE "server_brains" ADD COLUMN "ai_api_key_enc" text;