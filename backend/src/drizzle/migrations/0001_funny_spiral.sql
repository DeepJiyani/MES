CREATE TABLE "chemical_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_name" varchar(32) NOT NULL,
	"description" varchar(255),
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chemical_units_unit_name_unique" UNIQUE("unit_name")
);
--> statement-breakpoint
CREATE TABLE "shade_split_pieces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shade_split_id" uuid NOT NULL,
	"piece_id" uuid NOT NULL,
	"allocated_meters" numeric(14, 3) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"key" varchar(64) PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "defect_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type_name" varchar(128) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "defect_types_type_name_unique" UNIQUE("type_name")
);
--> statement-breakpoint
CREATE TABLE "fabric_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type_name" varchar(64) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fabric_types_type_name_unique" UNIQUE("type_name")
);
--> statement-breakpoint
CREATE TABLE "loom_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type_name" varchar(64) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loom_types_type_name_unique" UNIQUE("type_name")
);
--> statement-breakpoint
CREATE TABLE "machine_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_name" varchar(64) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "machine_classes_class_name_unique" UNIQUE("class_name")
);
--> statement-breakpoint
CREATE TABLE "quality_ratings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rating_name" varchar(32) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quality_ratings_rating_name_unique" UNIQUE("rating_name")
);
--> statement-breakpoint
CREATE TABLE "technical_parameters" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(128) NOT NULL,
	"unit" varchar(32) NOT NULL,
	"data_type" varchar(32) DEFAULT 'DECIMAL',
	"category" varchar(32) DEFAULT 'MECHANICAL',
	"description" text,
	"is_custom" boolean DEFAULT true,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "technical_parameters_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "program_rolls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"piece_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_colors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_step_id" uuid,
	"color_id" uuid,
	"dosage" numeric(12, 3) NOT NULL,
	"unit" varchar(32) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_permissions" (
	"user_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	CONSTRAINT "user_permissions_user_id_permission_id_unique" UNIQUE("user_id","permission_id")
);
--> statement-breakpoint
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_role_id_roles_id_fk";
--> statement-breakpoint
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_permission_id_permissions_id_fk";
--> statement-breakpoint
ALTER TABLE "chemicals" ALTER COLUMN "unit" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inward_lots" ALTER COLUMN "total_received_meters" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inward_lots" ALTER COLUMN "remaining_unassigned_meters" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inward_pieces" ALTER COLUMN "gross_weight_kg" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inward_pieces" ALTER COLUMN "tare_weight_kg" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inward_pieces" ALTER COLUMN "net_weight_kg" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inward_pieces" ALTER COLUMN "measured_length_m" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lab_trials" ALTER COLUMN "target_color" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "billing_address" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "machine_class" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "min_capacity_kg" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "max_capacity_kg" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "kanban_column_order" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "machines" ALTER COLUMN "status" SET DEFAULT 'IDLE';--> statement-breakpoint
ALTER TABLE "processes" ALTER COLUMN "required_machine_class" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "weavers" ALTER COLUMN "loom_type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "weavers" ALTER COLUMN "city_cluster" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "weavers" ALTER COLUMN "quality_rating" SET DATA TYPE varchar(16);--> statement-breakpoint
ALTER TABLE "programs" ALTER COLUMN "assigned_shade_meters" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "chemicals" ADD COLUMN "color_code" varchar(32);--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "parent_lot_id" uuid;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "challan_number" varchar(64);--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "lot_number" varchar(64);--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "color_id" uuid;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "glm" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "received_kg" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "inward_lots" ADD COLUMN "received_takas" integer;--> statement-breakpoint
ALTER TABLE "lab_trials" ADD COLUMN "gsm" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "lab_trials" ADD COLUMN "glm" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "processes" ADD COLUMN "applicable_parameters" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "meters_used" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "number_of_rolls" integer;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD COLUMN "gsm" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD COLUMN "glm" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "shade_split_pieces" ADD CONSTRAINT "shade_split_pieces_shade_split_id_shade_splits_id_fk" FOREIGN KEY ("shade_split_id") REFERENCES "public"."shade_splits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shade_split_pieces" ADD CONSTRAINT "shade_split_pieces_piece_id_inward_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."inward_pieces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_rolls" ADD CONSTRAINT "program_rolls_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_rolls" ADD CONSTRAINT "program_rolls_piece_id_inward_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."inward_pieces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_colors" ADD CONSTRAINT "recipe_colors_recipe_step_id_recipe_steps_id_fk" FOREIGN KEY ("recipe_step_id") REFERENCES "public"."recipe_steps"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_colors" ADD CONSTRAINT "recipe_colors_color_id_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD CONSTRAINT "inward_lots_color_id_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;