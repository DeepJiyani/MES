CREATE TABLE IF NOT EXISTS "sub_processes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sub_process_code" varchar(32) NOT NULL,
	"sub_process_name" varchar(128) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sub_processes_sub_process_code_unique" UNIQUE("sub_process_code"),
	CONSTRAINT "sub_processes_sub_process_name_unique" UNIQUE("sub_process_name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recipe_step_sub_processes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_step_id" uuid NOT NULL,
	"sub_process_id" uuid,
	"sub_process_name" varchar(128) NOT NULL,
	"sequence_no" integer NOT NULL,
	"temperature_target" numeric(8, 2),
	"dwell_time" numeric(10, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recipe_step_sub_process_chemicals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sub_process_step_id" uuid NOT NULL,
	"chemical_id" uuid NOT NULL,
	"dosage" numeric(12, 3) NOT NULL,
	"unit" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chemicals" ADD COLUMN IF NOT EXISTS "chemical_group" varchar(255);--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN IF NOT EXISTS "group_code" varchar(64);--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN IF NOT EXISTS "inward_date" timestamp with time zone DEFAULT now();--> statement-breakpoint
ALTER TABLE "colors" ADD COLUMN IF NOT EXISTS "color_group" varchar(64);--> statement-breakpoint
ALTER TABLE "colors" ADD COLUMN IF NOT EXISTS "unit" varchar(32) DEFAULT 'KG';--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD COLUMN IF NOT EXISTS "technical_parameters" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "recipe_step_sub_process_chemicals" ADD CONSTRAINT "recipe_step_sub_process_chemicals_sub_process_step_id_recipe_step_sub_processes_id_fk" FOREIGN KEY ("sub_process_step_id") REFERENCES "public"."recipe_step_sub_processes"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "recipe_step_sub_process_chemicals" ADD CONSTRAINT "recipe_step_sub_process_chemicals_chemical_id_chemicals_id_fk" FOREIGN KEY ("chemical_id") REFERENCES "public"."chemicals"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "recipe_step_sub_processes" ADD CONSTRAINT "recipe_step_sub_processes_recipe_step_id_recipe_steps_id_fk" FOREIGN KEY ("recipe_step_id") REFERENCES "public"."recipe_steps"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "recipe_step_sub_processes" ADD CONSTRAINT "recipe_step_sub_processes_sub_process_id_sub_processes_id_fk" FOREIGN KEY ("sub_process_id") REFERENCES "public"."sub_processes"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;