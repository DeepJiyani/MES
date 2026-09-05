ALTER TABLE "customers" ALTER COLUMN "billing_address" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "weavers" ALTER COLUMN "loom_type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "weavers" ALTER COLUMN "city_cluster" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "chemicals" ALTER COLUMN "unit" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "processes" ALTER COLUMN "required_machine_class" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "machine_class" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "min_capacity_kg" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "max_capacity_kg" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "kanban_column_order" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "kanban_column_order" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "status" SET DEFAULT 'IDLE';--> statement-breakpoint
ALTER TABLE "program_steps" ALTER COLUMN "required_machine_class" DROP NOT NULL;