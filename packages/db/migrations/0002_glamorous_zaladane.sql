CREATE TABLE "recompute_queue" (
	"server_member_id" uuid PRIMARY KEY NOT NULL,
	"enqueued_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recompute_queue" ADD CONSTRAINT "recompute_queue_server_member_id_server_members_id_fk" FOREIGN KEY ("server_member_id") REFERENCES "public"."server_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recompute_queue_by_enqueued" ON "recompute_queue" USING btree ("enqueued_at");