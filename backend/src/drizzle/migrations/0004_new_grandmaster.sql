CREATE TABLE "quality_customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quality_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quality_customers_quality_id_customer_id_unique" UNIQUE("quality_id","customer_id")
);
--> statement-breakpoint
ALTER TABLE "qualities" ADD COLUMN "customer_scope" varchar(32) DEFAULT 'GLOBAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "quality_customers" ADD CONSTRAINT "quality_customers_quality_id_qualities_id_fk" FOREIGN KEY ("quality_id") REFERENCES "public"."qualities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quality_customers" ADD CONSTRAINT "quality_customers_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;