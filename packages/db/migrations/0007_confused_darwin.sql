CREATE TYPE "public"."waitlist_status" AS ENUM('pending', 'contacted', 'approved', 'declined');--> statement-breakpoint
CREATE TABLE "waitlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"discord_handle" text,
	"email" text,
	"server_name" text NOT NULL,
	"note" text,
	"status" "waitlist_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
