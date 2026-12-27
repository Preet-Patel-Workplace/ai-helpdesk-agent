CREATE TABLE "ai_spending" (
	"payer" text NOT NULL,
	"month" text NOT NULL,
	"cost_micros" bigint NOT NULL,
	CONSTRAINT "ai_spending_payer_month_pk" PRIMARY KEY("payer","month")
);
--> statement-breakpoint
CREATE TABLE "fix_rules" (
	"organization_id" text NOT NULL,
	"kind" text NOT NULL,
	"mode" text NOT NULL,
	CONSTRAINT "fix_rules_organization_id_kind_pk" PRIMARY KEY("organization_id","kind")
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "ai_limit_dollars" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "fix_rules" ADD CONSTRAINT "fix_rules_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;