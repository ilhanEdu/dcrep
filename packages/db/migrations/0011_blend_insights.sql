ALTER TABLE "brain_examples" ADD COLUMN "content_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "server_brains" ADD COLUMN "blend_enabled" boolean DEFAULT false NOT NULL;