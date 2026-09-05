CREATE TABLE "lab_trial_instructions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation_id" uuid NOT NULL,
	"instruction_type" varchar(64) NOT NULL,
	"sequence_no" integer NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"chemical_id" uuid,
	"color_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_lab_trial_instructions_seq" UNIQUE("operation_id","sequence_no") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "lab_trial_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trial_process_id" uuid NOT NULL,
	"operation_name" varchar(128) NOT NULL,
	"operation_type_id" uuid,
	"sequence_no" integer NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_lab_trial_operations_seq" UNIQUE("trial_process_id","sequence_no") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "lab_trial_processes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trial_id" uuid NOT NULL,
	"process_id" uuid NOT NULL,
	"sequence_no" integer NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_lab_trial_processes_seq" UNIQUE("trial_id","sequence_no") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "recipe_instructions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation_id" uuid NOT NULL,
	"source_instruction_id" uuid,
	"instruction_type" varchar(64) NOT NULL,
	"sequence_no" integer NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"chemical_id" uuid,
	"color_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_process_id" uuid NOT NULL,
	"source_operation_id" uuid,
	"operation_name" varchar(128) NOT NULL,
	"operation_type_id" uuid,
	"sequence_no" integer NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_processes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_id" uuid NOT NULL,
	"source_process_id" uuid,
	"process_id" uuid NOT NULL,
	"sequence_no" integer NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lab_trials" ADD COLUMN "structure_version" varchar(8) DEFAULT 'v1' NOT NULL;--> statement-breakpoint
ALTER TABLE "lab_trial_instructions" ADD CONSTRAINT "lab_trial_instructions_operation_id_lab_trial_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."lab_trial_operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trial_instructions" ADD CONSTRAINT "lab_trial_instructions_chemical_id_chemicals_id_fk" FOREIGN KEY ("chemical_id") REFERENCES "public"."chemicals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trial_instructions" ADD CONSTRAINT "lab_trial_instructions_color_id_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trial_operations" ADD CONSTRAINT "lab_trial_operations_trial_process_id_lab_trial_processes_id_fk" FOREIGN KEY ("trial_process_id") REFERENCES "public"."lab_trial_processes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trial_operations" ADD CONSTRAINT "lab_trial_operations_operation_type_id_sub_processes_id_fk" FOREIGN KEY ("operation_type_id") REFERENCES "public"."sub_processes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trial_processes" ADD CONSTRAINT "lab_trial_processes_trial_id_lab_trials_id_fk" FOREIGN KEY ("trial_id") REFERENCES "public"."lab_trials"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trial_processes" ADD CONSTRAINT "lab_trial_processes_process_id_processes_id_fk" FOREIGN KEY ("process_id") REFERENCES "public"."processes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_instructions" ADD CONSTRAINT "recipe_instructions_operation_id_recipe_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."recipe_operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_instructions" ADD CONSTRAINT "recipe_instructions_source_instruction_id_lab_trial_instructions_id_fk" FOREIGN KEY ("source_instruction_id") REFERENCES "public"."lab_trial_instructions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_instructions" ADD CONSTRAINT "recipe_instructions_chemical_id_chemicals_id_fk" FOREIGN KEY ("chemical_id") REFERENCES "public"."chemicals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_instructions" ADD CONSTRAINT "recipe_instructions_color_id_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_operations" ADD CONSTRAINT "recipe_operations_recipe_process_id_recipe_processes_id_fk" FOREIGN KEY ("recipe_process_id") REFERENCES "public"."recipe_processes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_operations" ADD CONSTRAINT "recipe_operations_source_operation_id_lab_trial_operations_id_fk" FOREIGN KEY ("source_operation_id") REFERENCES "public"."lab_trial_operations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_operations" ADD CONSTRAINT "recipe_operations_operation_type_id_sub_processes_id_fk" FOREIGN KEY ("operation_type_id") REFERENCES "public"."sub_processes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_processes" ADD CONSTRAINT "recipe_processes_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_processes" ADD CONSTRAINT "recipe_processes_source_process_id_lab_trial_processes_id_fk" FOREIGN KEY ("source_process_id") REFERENCES "public"."lab_trial_processes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_processes" ADD CONSTRAINT "recipe_processes_process_id_processes_id_fk" FOREIGN KEY ("process_id") REFERENCES "public"."processes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lab_trial_processes_trial_id" ON "lab_trial_processes" ("trial_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lab_trial_operations_trial_process_id" ON "lab_trial_operations" ("trial_process_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lab_trial_instructions_operation_id" ON "lab_trial_instructions" ("operation_id");