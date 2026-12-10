-- Brings the drizzle snapshot back in line with the schema files.
-- Migrations 0008/0009 were hand-written without snapshots, and several tables/columns were
-- only ever created by service onModuleInit() DDL. Every statement here is idempotent so this
-- migration is safe both on a fresh database and on databases already patched at runtime.
CREATE TABLE IF NOT EXISTS "lot_outward_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lot_id" uuid NOT NULL,
	"outward_date" timestamp with time zone NOT NULL,
	"outward_takas" integer NOT NULL,
	"outward_meters" numeric(14, 3) NOT NULL,
	"f_meters" numeric(14, 3),
	"s_meters" numeric(14, 3),
	"challan_number" varchar(64),
	"remarks" text,
	"import_batch_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lot_outward_transactions" ADD COLUMN IF NOT EXISTS "f_meters" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "lot_outward_transactions" ADD COLUMN IF NOT EXISTS "s_meters" numeric(14, 3);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "program_recipe_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"master_recipe_id" uuid NOT NULL,
	"master_revision_no" integer DEFAULT 1 NOT NULL,
	"custom_processes" jsonb NOT NULL,
	"modified_parameters" jsonb DEFAULT '[]'::jsonb,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "program_recipe_overrides_program_id_unique" UNIQUE("program_id")
);
--> statement-breakpoint
ALTER TABLE "inward_lots" DROP CONSTRAINT IF EXISTS "inward_lots_lot_id_unique";--> statement-breakpoint
ALTER TABLE "programs" ALTER COLUMN "expected_completion_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN IF NOT EXISTS "remarks" text;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN IF NOT EXISTS "outward_status" varchar(32) DEFAULT 'AVAILABLE' NOT NULL;--> statement-breakpoint
UPDATE "inward_lots" SET "outward_status" = 'AVAILABLE' WHERE "outward_status" IS NULL;--> statement-breakpoint
ALTER TABLE "inward_lots" ALTER COLUMN "outward_status" SET DEFAULT 'AVAILABLE';--> statement-breakpoint
ALTER TABLE "inward_lots" ALTER COLUMN "outward_status" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN IF NOT EXISTS "total_water_liters" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN IF NOT EXISTS "total_fabric_weight_kg" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN IF NOT EXISTS "is_recipe_customized" boolean DEFAULT false;--> statement-breakpoint
-- Foreign keys: runtime DDL created some of these under Postgres' default *_fkey names,
-- so only add a constraint when the column has no foreign key yet.
DO $$
DECLARE
	fk record;
BEGIN
	FOR fk IN
		SELECT * FROM (VALUES
			('lot_outward_transactions', 'lot_id', 'lot_outward_transactions_lot_id_inward_lots_id_fk', 'inward_lots', 'NO ACTION'),
			('lot_outward_transactions', 'created_by', 'lot_outward_transactions_created_by_users_id_fk', 'users', 'NO ACTION'),
			('program_recipe_overrides', 'program_id', 'program_recipe_overrides_program_id_programs_id_fk', 'programs', 'CASCADE'),
			('program_recipe_overrides', 'master_recipe_id', 'program_recipe_overrides_master_recipe_id_recipes_id_fk', 'recipes', 'NO ACTION'),
			('program_recipe_overrides', 'updated_by', 'program_recipe_overrides_updated_by_users_id_fk', 'users', 'NO ACTION')
		) AS t(tbl, col, conname, reftbl, ondelete)
	LOOP
		IF NOT EXISTS (
			SELECT 1
			FROM pg_constraint c
			JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
			WHERE c.contype = 'f'
				AND c.conrelid = format('public.%I', fk.tbl)::regclass
				AND a.attname = fk.col
		) THEN
			EXECUTE format(
				'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.%I(id) ON DELETE %s ON UPDATE NO ACTION',
				fk.tbl, fk.conname, fk.col, fk.reftbl, fk.ondelete
			);
		END IF;
	END LOOP;
END $$;
