ALTER TABLE "agent_steps" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "agent_steps" ADD COLUMN "reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_steps" ADD COLUMN "facts" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_steps" ADD COLUMN "is_staff_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_steps" ADD COLUMN "duration_ms" integer;