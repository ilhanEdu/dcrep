ALTER TABLE "contributions" ADD COLUMN "content" text;--> statement-breakpoint
ALTER TABLE "endorsements" ADD COLUMN "sybil_flagged" boolean DEFAULT false NOT NULL;